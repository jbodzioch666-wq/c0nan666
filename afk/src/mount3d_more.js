/* Depthcrawl AFK - mount3d_more.js: eight mounts with models of their own (tools/afk-mounts/beasts), as lines for mount3d.js (AFKMount.add; what a line may hold is told there).
 * Three files, each asked for only when one of its mounts is out: art/props/mt_land.js (the pony, the mule's bags and roll, the lantern), mt_vault.js (camel, ram, cog wheel),
 * mt_wing.js (heron, seahorse, ray). The Tunnel Pony and the Ore Mule are one model in two coats, the Storm Ray and the Abyssal Ray too.
 * No lights: panes, lightning and cracks shine by AFKPost.shine. The numbers of a line are the model's own metres, +z its front. */
(function () {
  'use strict';
  const A = window.AFKMount; if (!A || !window.AFKProps) return;
  const { sm, mix, rng, Piece, finish, strap, cloth, saddle, canvas, STUFF, stuff, ahead, UT } = A.kit, P3 = window.AFKProps;
  P3.from('mt_land', ['mt_pony', 'mt_bag', 'mt_roll', 'mt_lamp']); P3.from('mt_vault', ['mt_camel', 'mt_ram', 'mt_cog']); P3.from('mt_wing', ['mt_heron', 'mt_seahorse', 'mt_ray']);
  const sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min, SH = window.AFKPost ? window.AFKPost.shine : (m) => m;

  // ------------------------------------------------------------------ tools
  const best = (W) => { W = W.filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]); return W.length ? W.slice(0, 4) : [[0, 1]]; };
  // a piece of art/props hung whole on one bone: o { at [x, y, z], rot [x, y, z], k (or [kx, ky, kz]), bone, mat }. A mirrored one (a negative kx) has its faces turned round
  function* part(M, name, o) {
    let got = 0; P3.load(name).then((g) => { got = g || -1; }); while (!got) yield 'wait'; if (got === -1) return null; let me = null; got.traverse((m) => { if (m.isMesh) me = me || m; });
    const T = M.T, g = me.geometry, a = g.attributes, n = a.position.count, k = Array.isArray(o.k) ? o.k : [o.k || 1, o.k || 1, o.k || 1], q = Piece(), X = new T.Matrix4().compose(new T.Vector3(...o.at), new T.Quaternion().setFromEuler(new T.Euler(...(o.rot || [0, 0, 0]))), new T.Vector3(...k)), Q = new T.Matrix3().getNormalMatrix(X), v = new T.Vector3(), w = [[o.bone, 1]]; q.n = [];
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(X); q.p.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(Q).normalize(); q.n.push(v.x, v.y, v.z); q.uv.push(a.uv.getX(i), a.uv.getY(i)); q.on.push(w); }
    const f = k[0] * k[1] * k[2] < 0; for (let i = 0; i < g.index.count; i += 3) q.ix.push(g.index.getX(i), g.index.getX(i + (f ? 2 : 1)), g.index.getX(i + (f ? 1 : 2))); yield;
    MAT[name] = MAT[name] || me.material; const mt = o.mat ? own(o.mat, () => { const c = me.material.clone(); c.userData = {}; return o.make(c); }) : own(name, () => { const c = me.material.clone(); c.userData = {}; c.name = 'afkMount:' + name; return c; });
    const m = M.wear(finish(T, M.skin, q, mt, name.slice(3))); yield; return m;
  }
  const MAT = {}, OWN = {}; function own(k, fn) { return OWN[k] || (OWN[k] = fn()); }
  // the lantern: iron, its four panes alight (the picture's pale texels), a flame that is never quite still
  const lampMat = (c) => { c.onBeforeCompile = (sh) => { sh.uniforms.uT = UT; sh.fragmentShader = 'uniform float uT;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 own = vec3(0.0); { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)), p = smoothstep(0.1, 0.24, l), v = 0.86 + 0.09 * sin(uT * 8.7) + 0.07 * sin(uT * 5.1 + 1.3); own = vec3(1.0, 0.42, 0.1) * p * (0.4 + 1.2 * l) * 1.25 * v; diffuseColor.rgb = mix(c * 0.8, vec3(0.34, 0.15, 0.045), p); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += own;'); }; c.customProgramCacheKey = () => 'afkMountLantern'; c.name = 'afkMount:lamp'; return SH(c, 0.4, 'own'); };
  const lamp = (M, o) => part(M, 'mt_lamp', Object.assign({ mat: 'lamp', make: lampMat }, o));
  // a ring of strap round a body: its middle c [y, z], u [y, z] the way up in its plane, n [y, z] the way across it, w half its width
  const ring = (c, u, n, w, mx) => (t, l) => { const a = t * 6.2832; return [[mx || 0, c[0] + n[0] * l * w, c[1] + n[1] * l * w], [sin(a), cos(a) * u[0], cos(a) * u[1]]]; };
  // the middle line of a body: the x half way between its sides, by z
  function* middle(cast, y, z0, z1) { const n = 30, L = []; for (let i = 0; i <= n; i++) { const z = mix(z0, z1, i / n), a = cast([0, y, z], [1, 0, 0]), b = cast([0, y, z], [-1, 0, 0]); L.push(a && b ? (a.r - b.r) / 2 : null); if (i % 5 === 4) yield; } for (let i = 0; i <= n; i++) if (L[i] === null) L[i] = L[i - 1] || L.find((v) => v !== null) || 0; return (z) => { const t = max(0, min(n - 0.001, (z - z0) / (z1 - z0) * n)), i = Math.floor(t); return mix(L[i], L[i + 1], t - i); }; }
  // the same tools on a back that slopes: worked level, then turned by `a` round the x line through [y, z]
  function sloped(M, cast, a, y0, z0) {
    const c = cos(a), s = sin(a), to = (y, z) => [y0 + (y - y0) * c - (z - z0) * s, z0 + (y - y0) * s + (z - z0) * c];
    return { cast: (o, d) => { const p = to(o[1], o[2]); return cast([o[0], p[0], p[1]], [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c]); },
      M: Object.assign({}, M, { wear(m) { const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, nn = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const p = to(P.getY(i), P.getZ(i)); P.setY(i, p[0]); P.setZ(i, p[1]); nn[i * 3] = N.getX(i); nn[i * 3 + 1] = N.getY(i) * c - N.getZ(i) * s; nn[i * 3 + 2] = N.getY(i) * s + N.getZ(i) * c; } m.geometry.setAttribute('normal', new M.T.BufferAttribute(nn, 3)); return M.wear(m); } }) };
  }
  // four legs standing, the rest at ease: K as mount3d.js gives it, the bones that are there
  function quad(K, o) {
    const { b, t, n, y, h, nib, br, low } = K, sw = sin(t * 0.31) * 0.01, f = Math.pow(max(0, sin(t * 0.77)), 24), fl = (u) => Math.pow(max(0, sin(t * u)), 30), p0 = b.trunk.userData.p0;
    b.trunk.position.set(p0.x + sw, p0.y - 0.004 - 0.003 * cos(t * 0.62), p0.z); b.trunk.rotation.z = -sw * 0.8; if (b.belly) b.belly.scale.set(1 + 0.014 * br, 1 + 0.007 * br, 1);
    b.neck.rotation.set(n * low * 0.62 + 0.012 * br, y * 0.32, 0); b.neck2.rotation.set(n * low * 0.5, y * 0.34, 0); b.head.rotation.set(n * low * (o.head || 0.1) + h + 0.02 * sin(t * 0.9) + nib * 0.04 * sin(t * 3.3), y * 0.32, 0.03 * sin(t * 0.53));
    if (b.earL) { b.earL.rotation.set(-0.3 * fl(0.9), 0.5 * fl(0.61), 0); b.earR.rotation.set(-0.3 * fl(0.73), -0.5 * fl(1.07), 0); if (o.ears) { b.earL.scale.set(...o.ears); b.earR.scale.set(...o.ears); } }
    if (b.tail) { const g = o.tail || 1; b.tail.rotation.set(0.02 * br, 0, g * (0.05 * sin(t * 0.8) + 0.17 * f * sin(t * 7))); b.tail2.rotation.set(0.04 * sin(t * 0.7 + 1), 0, g * (0.07 * sin(t * 0.8 - 0.7) + 0.2 * f * sin(t * 7 - 0.9))); }
    if (b.lamp) b.lamp.rotation.set(-(b.neck.rotation.x + (o.hung ? b.neck2.rotation.x : 0)) * (o.level || 0) + 0.04 * sin(t * 1.9), 0, sw * 2 + 0.03 * sin(t * 2.3));
  }

  // ------------------------------------------------------------------ the pony and the mule
  // (harness leather: darker, both its sides seen where it hangs free)
  STUFF.harness = STUFF.harness || (() => { const m = STUFF.leather(); m.color.setRGB(0.5, 0.42, 0.38); m.side = window.THREE.DoubleSide; m.name = 'afkMount:harness'; return m; });
  STUFF.rope = STUFF.rope || (() => new window.THREE.MeshStandardMaterial({ map: canvas(128, 64, (x, w, h) => { x.fillStyle = '#8f7a55'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(48,34,18,0.8)'; x.lineWidth = 5; for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 16, h); x.lineTo(i * 16 + 26, 0); x.stroke(); } return [31, 0.3]; }), roughness: 0.95, name: 'afkMount:rope' }));
  STUFF.sacking = STUFF.sacking || (() => new window.THREE.MeshStandardMaterial({ map: canvas(256, 512, (x, w, h) => { x.fillStyle = '#4c4438'; x.fillRect(0, 0, w, h); x.fillStyle = '#5b2f22'; for (const v of [0.05, 0.1, 0.86, 0.91]) x.fillRect(w * v, 0, w * 0.028, h); x.fillStyle = '#2e2820'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); x.fillRect(0, 0, 7, h); x.fillRect(w - 7, 0, 7, h); return [23, 0.42, 4]; }), roughness: 0.96, name: 'afkMount:sacking' }));
  const PONY = {
    still: 'mt_pony', low: 0.62,
    bones: [['ground', -1, 0, 0, 0], ['trunk', 0, 0, 0.7, 0.1], ['belly', 1, 0, 0.75, 0.12], ['neck', 1, 0, 0.93, 0.42], ['neck2', 3, 0, 1.08, 0.6], ['head', 4, 0, 1.2, 0.73], ['earL', 5, 0.1, 1.27, 0.77], ['earR', 5, -0.1, 1.27, 0.77], ['tail', 1, 0, 0.98, -0.49], ['tail2', 8, 0, 0.6, -0.52], ['lamp', 3, 0, 0.7, 0.66]],
    weigh(x, y, z) {
      const s = (y - 0.93) * 0.68 + (z - 0.42) * 0.73, t0 = y > 0.62 ? sm(-0.485, -0.53, z) : sm(-0.43 - 0.05 * sm(0.2, 0.0, y), -0.47 - 0.05 * sm(0.2, 0.0, y), z);
      if (z < -0.42 && t0 > 0.02) { const b = sm(0.9, 0.35, y); return best([[1, 1 - t0], [8, t0 * (1 - b)], [9, t0 * b]]); }
      const hi = sm(0.62, 0.8, y + (z - 0.4) * 0.4), n = sm(-0.02, 0.26, s) * hi, n2 = sm(0.16, 0.36, s) * hi, q = z - (0.68 + (1.35 - y) * 0.27), hd = sm(-0.05, 0.05, q) * hi;
      if (y > 1.24 && abs(x) > 0.055 && z > 0.72 && z < 0.86) { const e = sm(1.25, 1.31, y) * sm(0.055, 0.08, abs(x)); return best([[5, 1 - e], [x > 0 ? 6 : 7, e]]); }
      const up = sm(0.08, 0.7, y), be = 0.8 * sm(0.42, 0.55, y) * sm(1.02, 0.85, y) * sm(-0.2, 0.0, z) * sm(0.42, 0.25, z), r = (1 - hd) * (1 - n);
      return best([[5, hd], [4, (1 - hd) * n * n2], [3, (1 - hd) * n * (1 - n2)], [0, r * (1 - up)], [2, r * up * be], [1, r * up * (1 - be)]]);
    }
  };
  // the headstall: a band round the nose, one behind the ears, a strap up each cheek
  function* halter(M, L, mat) {
    const H = yield* M.skin.part([4, 5]), d = [-0.83, 0.56], u = [0.56, 0.83];   // (d: down the nose, u: out of its bridge)
    yield* strap(L, H, ring([1.045, 0.845], u, d, 0.012), { n: 44, out: 0.004, th: 0.004, rep: 6, most: 0.115 }); yield;
    yield* strap(L, H, ring([1.17, 0.735], [0.88, -0.47], [-0.47, -0.88], 0.012), { n: 48, out: 0.004, th: 0.004, rep: 8 }); yield;
    for (const s of [-1, 1]) yield* strap(L, H, (t, l) => [[0, 1.052 + 0.13 * t + 0.6 * l * 0.011, 0.85 - 0.11 * t + 0.8 * l * 0.011], [s, 0, 0]], { n: 18, out: 0.004, th: 0.004, rep: 3, flip: s > 0 });
    void mat;
  }
  const ALL = [0, 1, 2, 3, 4, 8];
  A.add('delvings_mount', Object.assign({}, PONY, {
    tall: 1.4,
    // (its picture is a pale coat, so both animals come out of it: here black, a little brown where the winter hair is worn, the muzzle dark, the eye wet)
    shade: { id: 'pony', color: 'float k = pow(clamp(l / 0.13, 0.0, 3.0), 1.15); c = mix(vec3(0.021, 0.019, 0.019), vec3(0.034, 0.025, 0.019), smoothstep(0.25, 0.75, vAt.y) * smoothstep(0.8, 0.45, vAt.y)) * (0.35 + 0.65 * k); if (vAt.y < 0.09) c = vec3(0.022, 0.019, 0.016) * (0.5 + 0.5 * k);' },
    live(K) { quad(K, { level: 1 }); },
    *tack(M) {
      yield* ahead('harness'); const T = M.T, cast = yield* M.skin.part(ALL), L = Piece(); yield* halter(M, L);
      yield* strap(L, cast, ring([0.9, 0.46], [0.73, -0.69], [0.69, 0.73], 0.02), { n: 64, out: 0.008, th: 0.006, rep: 12, taut: 90 }); M.wear(finish(T, M.skin, L, stuff('harness'), 'straps')); yield;
      const h = cast([0, 0.72, 0.4], [0, 0, 1]); yield* lamp(M, { k: 0.86, at: [0, 0.435, (h ? 0.4 + h.r : 0.6) + 0.075], rot: [0, 0.4, 0], bone: 10 });
    }
  }));
  A.add('rustgut_mount', Object.assign({}, PONY, {
    tall: 1.5, low: 0.5,
    // (brown-grey, pale round the muzzle, the eyes and under the belly, dark down the legs, a dark line along the back and over the shoulders)
    shade: { id: 'mule', color: 'float k = clamp(l / 0.13, 0.25, 2.2), x = abs(vAt.x); vec3 q = vec3(0.125, 0.088, 0.062) * k; q = mix(q, vec3(0.05, 0.036, 0.028) * k, smoothstep(0.55, 0.2, vAt.y) * 0.85); q = mix(q, vec3(0.3, 0.25, 0.2) * k, max(smoothstep(0.6, 0.46, vAt.y) * step(-0.25, vAt.z) * step(vAt.z, 0.36), smoothstep(0.84, 0.9, vAt.z) * smoothstep(1.12, 1.02, vAt.y)) * 0.8); q = mix(q, vec3(0.03, 0.022, 0.018) * k, max(smoothstep(0.035, 0.012, x) * step(0.9, vAt.y), smoothstep(0.035, 0.012, abs(vAt.z - 0.33)) * smoothstep(0.7, 0.85, vAt.y)) * 0.85 * step(vAt.z, 0.6)); if (vAt.y < 0.09) q = vec3(0.03, 0.025, 0.02) * k; c = q;' },
    live(K) { quad(K, { level: 1, ears: [1.12, 1.75, 1.05] }); },
    *tack(M) {
      yield* ahead('harness'); yield* ahead('sacking'); yield* ahead('rope'); const T = M.T, S = M.skin, cast = yield* S.part(ALL), mid = yield* middle(cast, 0.75, -0.35, 0.4), L = Piece(), C = Piece(); yield* halter(M, L);
      yield* cloth(C, cast, { z: [-0.3, 0.27], y: 0.72, mid, round: () => 1.75, out: 0.012 }); M.wear(finish(T, S, C, stuff('sacking'), 'cloth')); yield;
      for (const z of [0.17, -0.13]) yield* strap(L, cast, (t, l) => { const a = t * 6.2832; return [[mid(z), 0.74, z + l * 0.016], [sin(a), cos(a), 0]]; }, { n: 64, out: 0.016, th: 0.005, rep: 14, most: 0.33 });
      yield* strap(L, cast, (t, l) => { const a = (t * 2 - 1) * 1.7, z = 0.2; return [[0, 0.76 + l * 0.016, z], [sin(a), 0, cos(a)]]; }, { n: 56, out: 0.01, th: 0.005, rep: 12, flip: true, taut: 200 }); M.wear(finish(T, S, L, stuff('harness'), 'straps')); yield;
      // the bags on both sides, the roll across the back, a rope over it all
      const z = -0.015, top = cast([0, 0.74, z], [0, 1, 0]), y1 = 0.74 + (top ? top.r : 0.3); for (const s of [1, -1]) { const h = cast([0, 0.86, z], [s, 0, 0]), w = (h ? h.r : 0.25); yield* part(M, 'mt_bag', { at: [s * (w + 0.075), 0.575, z], rot: [0.0, s * Math.PI / 2, 0], k: [1.12 * s, 0.98, 0.72], bone: 1 }); }
      for (const [dx, dy, r, k] of [[0.0, 0.03, 0.0, 1.0], [0.0, 0.25, 0.12, 0.8]]) yield* part(M, 'mt_roll', { at: [dx, y1 + dy - 0.05, z + (dy > 0.1 ? 0.02 : 0)], rot: [0, r, 0], k: [k * 1.12, k * 0.86, k * 0.86], bone: 1 });
      const R = Piece(); for (const x of [-0.19, 0.19]) { const pts = [], cy = y1 + 0.19, n = 32; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, e = (v) => Math.sign(v) * Math.pow(abs(v), 0.72); pts.push(new T.Vector3(x + 0.02 * sin(a * 2), cy + 0.222 * e(cos(a)), z + 0.01 + 0.132 * e(sin(a)))); }
        const tg = new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 60, 0.008, 6, true), b0 = R.on.length, tp = tg.attributes.position, tu = tg.attributes.uv; for (let i = 0; i < tp.count; i++) { R.p.push(tp.getX(i), tp.getY(i), tp.getZ(i)); R.uv.push(tu.getX(i) * 30, tu.getY(i)); R.on.push([[1, 1]]); } for (let i = 0; i < tg.index.count; i++) R.ix.push(b0 + tg.index.getX(i)); tg.dispose(); yield; }
      M.wear(finish(T, S, R, stuff('rope'), 'rope')); yield;
      const h = cast([0, 0.72, 0.4], [0, 0, 1]); yield* lamp(M, { k: 0.86, at: [0, 0.505, (h ? 0.4 + h.r : 0.6) + 0.05], rot: [0, 0.4, 0], bone: 10 });
    }
  }));

  // ------------------------------------------------------------------ the camel of bones: its joints bound with wire, all of it a little loose
  A.add('necropolis_mount', {
    still: 'mt_camel', tall: 2.2, low: 0.42,
    bones: [['ground', -1, 0, 0, 0], ['trunk', 0, 0, 1.1, 0], ['neck', 1, 0.04, 1.4, 0.55], ['neck2', 2, 0.07, 1.42, 0.82], ['head', 3, 0.07, 1.94, 0.87], ['tail', 1, 0.04, 1.42, -0.66], ['tail2', 5, 0.05, 1.12, -0.79]],
    weigh(x, y, z) {
      if (z < -0.6 && y > 0.74 && y < 1.5) { const t = sm(-0.63, -0.7, z) * (y > 1.2 ? sm(1.52, 1.4, y) : 1), b = sm(1.25, 1.02, y); if (t > 0.02) return best([[1, 1 - t], [5, t * (1 - b)], [6, t * b]]); }
      const f = sm(0.48, 0.68, z) * sm(1.16, 1.28, y), n2 = f * sm(0.66, 0.86, z) * sm(1.3, 1.46, y), hd = f * sm(1.88, 1.96, y), up = sm(0.1, 1.0, y);
      return best([[4, hd], [3, (1 - hd) * n2], [2, (1 - hd) * (f - n2)], [0, (1 - f) * (1 - up)], [1, (1 - f) * up]]);
    },
    live(K) { quad(K, { head: -0.55, tail: 0.8 }); K.b.head.rotation.x += 0.14; const { b, t } = K, r = Math.pow(max(0, sin(t * 0.37)), 40); b.head.rotation.z += 0.05 * r * sin(t * 23); b.neck2.rotation.z = 0.02 * r * sin(t * 19); }   // (now and then its bones rattle)
  });

  // ------------------------------------------------------------------ the clockwork ram: a cog wheel turning in the round opening of its side, the head going round in small clicks
  A.add('undervault_mount', {
    still: 'mt_ram', tall: 1.5, low: 0.3,
    bones: [['ground', -1, 0, 0, 0], ['trunk', 0, 0, 0.6, 0], ['neck', 1, 0.03, 1.02, 0.45], ['head', 2, 0.03, 1.2, 0.52], ['cogL', 1, 0.33, 0.79, 0.13], ['cogR', 1, -0.31, 0.79, 0.13]],
    weigh(x, y, z) { const m = z < 0.36 && y < 1.13 ? 0 : 1, n = sm(0.98, 1.1, y) * m, hd = max(sm(1.1, 1.18, y), sm(0.66, 0.7, z) * sm(1.0, 1.06, y)) * m, up = sm(0.45, 0.55, y); return best([[3, hd], [2, (1 - hd) * n], [0, (1 - hd) * (1 - n) * (1 - up)], [1, (1 - hd) * (1 - n) * up]]); },
    // (the plates as painted, their brass brighter, the glass eyes lit from behind)
    glow: (x, y, z) => [abs(y - 1.3) < 0.05 && z > 0.55 && z < 0.72 && abs(x - 0.03) > 0.07 ? 1 : 0, 0, 0],
    shade: { id: 'ram', k: 0.3, color: 'float eye = smoothstep(0.5, 1.0, vGlow.x) * smoothstep(1.9, 2.6, c.r / max(c.g, 0.002)) * smoothstep(0.03, 0.08, c.r); float well = smoothstep(0.135, 0.12, length(vAt.yz - vec2(0.79, 0.13))) * step(0.2, abs(vAt.x)); c = mix(pow(c, vec3(0.86)), vec3(0.006, 0.005, 0.004), well) * vec3(1.62, 1.42, 1.05); own = vec3(1.0, 0.36, 0.06) * eye * 1.3;' },
    live(K) {
      const { b, t, dt, L } = K, sw = sin(t * 0.31) * 0.004, p0 = b.trunk.userData.p0; b.trunk.position.set(p0.x + sw, p0.y + 0.0015 * sin(t * 6.3), p0.z);
      // (the head goes in clicks: 9 to a quarter turn, each a quick push that settles)
      const tick = (k, v, step) => { const w = Math.round(v / step) * step, q = L[k] || (L[k] = { a: w, v: 0 }); for (let i = 0; i < 2; i++) { const h = min(dt, 0.05) / 2; q.v += (900 * (w - q.a) - 34 * q.v) * h; q.a += q.v * h; } return q.a; };
      b.neck.rotation.set(tick('tn', K.n * K.low, 0.06), tick('ty', K.y * 0.9, 0.09), 0); b.head.rotation.set(tick('th', K.n * K.low + K.h, 0.06), tick('tz', K.y * 0.4, 0.07), 0);
      L.cog = (L.cog || 0) + dt * 0.55; const a = L.cog, c = Math.floor(a / 0.3927), e = sm(0, 1, a / 0.3927 - c) * 0.6 + (a / 0.3927 - c) * 0.4, r = (c + e) * 0.3927; b.cogL.rotation.x = r; b.cogR.rotation.x = r;
    },
    *tack(M) { for (const s of [1, -1]) yield* part(M, 'mt_cog', { at: [s > 0 ? 0.315 : -0.297, 0.79 - 0.139, 0.13], rot: [0, s * Math.PI / 2, 0], k: [0.78, 0.78, 0.5], bone: s > 0 ? 4 : 5, mat: 'cog', make: (c) => { c.color.setRGB(1.5, 1.35, 1.0); c.name = 'afkMount:cog'; return c; } }); }
  });

  // ------------------------------------------------------------------ the heron
  A.add('fen_mount', {
    still: 'mt_heron', tall: 2.3, low: 0.75,
    bones: [['ground', -1, 0, 0, 0], ['trunk', 0, 0, 0.95, -0.15], ['breast', 1, 0, 1.25, 0.15], ['neck', 1, 0, 1.45, 0.3], ['neck2', 3, 0, 1.78, 0.36], ['head', 4, 0, 2.05, 0.08], ['tail', 1, 0, 1.0, -0.7]],
    weigh(x, y, z) {
      const m = max(sm(0.12, 0.26, z), sm(1.74, 1.82, y)), n = sm(1.36, 1.66, y) * m, n2 = sm(1.68, 1.95, y) * m, hd = sm(-0.05, 0.05, y - (2.0 - max(0, z - 0.2) * 0.5)) * m * (y > 1.7 ? 1 : 0), up = sm(0.62, 0.9, y), ta = 0.8 * sm(-0.6, -1.05, z), be = 0.7 * sm(-0.1, 0.2, z) * sm(0.95, 1.1, y), r = (1 - hd) * (1 - n);
      return best([[5, hd], [4, (1 - hd) * n * n2], [3, (1 - hd) * n * (1 - n2)], [0, r * (1 - up)], [6, r * up * ta], [2, r * up * (1 - ta) * be], [1, r * up * (1 - ta) * (1 - be)]]);
    },
    shade: { id: 'heron', color: 'c *= vec3(1.12, 1.13, 1.16);' },
    live(K) {
      const { b, t, dt, n, y, h, br, low, L } = K, sw = sin(t * 0.27) * 0.014, p0 = b.trunk.userData.p0; b.trunk.position.set(p0.x + sw, p0.y + 0.004 * br, p0.z); b.trunk.rotation.set(0.01 * sin(t * 0.41), 0, -sw); b.breast.scale.set(1 + 0.02 * br, 1, 1 + 0.02 * br);
      // (a bird's head turns by jerks and is still between)
      if (!(L.jt > 0)) { L.jt = 0.7 + 2.4 * L.R(); L.jy = (L.R() - 0.5) * 0.9; L.jp = (L.R() - 0.5) * 0.22; } L.jt -= dt; const k = 1 - Math.exp(-dt * 11); L.ay = mix(L.ay || 0, (y * 0.8 + L.jy) * (1 - 0.7 * max(0, n)), k); L.ap = mix(L.ap || 0, L.jp, k);
      const f = Math.pow(max(0, sin(t * 0.43)), 30); b.neck.rotation.set(n * low * 1.0 + 0.015 * br, L.ay * 0.2, 0); b.neck2.rotation.set(n * low * 0.55 - 0.05, L.ay * 0.35, 0); b.head.rotation.set(h - n * low * 0.35 + L.ap, L.ay * 0.65, 0.12 * L.ay); b.tail.rotation.set(0.02 * br, 0.16 * f * sin(t * 13), 0);
    },
    // (a small saddle high on the back, over a felt; its girth before the legs)
    *tack(M) {
      yield* ahead('harness'); yield* ahead('sacking'); const cast0 = yield* M.skin.part([0, 1, 2, 3, 6]), Q = sloped(M, cast0, -0.36, 1.3, -0.16), cast = Q.cast, mid = () => 0, S = M.skin, T = M.T, L = Piece(), C = Piece();
      yield* cloth(C, cast, { z: [-0.4, 0.14], y: 1.3, mid, round: () => 1.62, out: 0.014 }); Q.M.wear(finish(T, S, C, stuff('sacking'), 'cloth')); yield;
      yield* strap(L, cast, (t, l) => { const a = t * 6.2832; return [[0, 1.3, -0.05 + l * 0.02], [sin(a), cos(a), 0]]; }, { n: 72, out: 0.017, th: 0.006, rep: 16 }); Q.M.wear(finish(T, S, L, stuff('harness'), 'straps')); yield;
      const h = cast([0, 1.3, -0.12], [0, 1, 0]); yield* saddle(Q.M, { k: 0.78, z: -0.12, top: 1.3 + (h ? h.r : 0.35) + 0.012, up: -0.05, out: 0.022, cast, mid, bones: [[1, 1]] });
    }
  });

  // ------------------------------------------------------------------ the seahorse over its pool
  const POOL = () => own('pool', () => { const T = window.THREE, tx = canvas(256, 256, (x, w) => { const R = rng(77), c = w / 2; x.clearRect(0, 0, w, w); for (let i = 9; i >= 0; i--) { x.fillStyle = 'rgba(255,255,255,0.2)'; x.beginPath(); for (let j = 0; j <= 72; j++) { const a = j / 72 * 6.2832, r = c * (0.8 + i * 0.012 + 0.035 * sin(a * 3 + 1) + 0.03 * sin(a * 5 + 2.2) + 0.012 * sin(a * 11)); x.lineTo(c + cos(a) * r, c + sin(a) * r); } x.fill(); } void R; }), m = new T.MeshStandardMaterial({ color: 0x0b1c1d, alphaMap: null, map: tx, transparent: true, opacity: 0.9, roughness: 0.2, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, name: 'afkMount:pool' });
    m.onBeforeCompile = (sh) => { sh.uniforms.uT = UT; sh.vertexShader = 'varying vec2 vPl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPl = position.xz;'); sh.fragmentShader = 'uniform float uT;\nvarying vec2 vPl;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  { float r = length(vPl); vec2 d = vPl / max(r, 0.001); float w = cos(r * 46.0 - uT * 2.6) * 0.16 * smoothstep(0.62, 0.1, r) + 0.05 * sin(vPl.x * 21.0 + uT * 1.1) + 0.05 * sin(vPl.y * 17.0 - uT * 0.9); normal = normalize(normal + (viewMatrix * vec4(d.x * w, 0.0, d.y * w, 0.0)).xyz); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float fr = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.52, 0.55), fr * 0.4); }'); }; m.customProgramCacheKey = () => 'afkMountPool'; m.userData.keep = true; return m; });
  A.add('drownchapel_mount', {
    still: 'mt_seahorse', tall: 1.72, low: 0.35, hover: [0.05, 0.3],
    bones: [['trunk', -1, 0, 1.0, -0.05], ['neck', 0, 0, 1.32, -0.08], ['head', 1, 0, 1.46, -0.06], ['tail', 0, 0, 0.66, -0.12], ['tail2', 3, 0, 0.42, -0.24], ['tail3', 4, 0, 0.1, -0.05], ['tail4', 5, 0, 0.3, 0.24], ['fin', 0, 0, 1.18, -0.27]],
    weigh(x, y, z) {
      if (z < -0.245 && y > 1.0 && y < 1.36 && abs(x) < 0.05) { const f = sm(-0.245, -0.3, z); return best([[0, 1 - f], [7, f]]); }
      if (y > 0.6) { const n = sm(1.2, 1.42, y), h = sm(1.4, 1.5, y - (z > 0.02 ? 0 : 0.02)), hd = max(h, sm(0.02, 0.1, z) * sm(1.36, 1.4, y)), t = sm(0.76, 0.6, y) * 0.5; return best([[2, hd], [1, (1 - hd) * n], [0, (1 - hd) * (1 - n) * (1 - t)], [3, (1 - hd) * (1 - n) * t]]); }
      // (the tail by how far round its curl a point lies: down the back, under, up the front, and inward)
      const cy = 0.29, cz = 0, r = Math.hypot(y - cy, z - cz), a = Math.atan2(-(z - cz), y - cy); if (r < 0.165) return [[6, 1]]; let u = a < -0.1 ? a + 6.2832 : a; if (u > 6.05 || (u < 0.45 && z > -0.03 && y < 0.55)) u = 6.1;   // (0 at the top, 1.57 behind, 3.14 under, 4.7 before)
      const w1 = sm(0.3, 1.2, u), w2 = sm(1.7, 3.0, u), w3 = sm(3.5, 4.8, u), top = 0.5 * sm(0.52, 0.6, y) * (u < 1 ? 1 : 0); return best([[0, top], [3, (1 - w1) * (1 - top)], [4, w1 * (1 - w2)], [5, w2 * (1 - w3)], [6, w3]]);
    },
    shade: { id: 'seahorse', color: 'c = mix(c, vec3(l), 0.35) * vec3(1.0, 1.02, 1.03);' },
    live(K) {
      const { b, t, n, y, h, br, low } = K, p0 = b.trunk.userData.p0, up = 0.26 + 0.055 * sin(t * 0.85); b.trunk.position.set(0.02 * sin(t * 0.43), p0.y + up, p0.z); b.trunk.rotation.set(0.05 * sin(t * 0.85 - 0.8), 0.06 * sin(t * 0.36), 0.03 * sin(t * 0.52)); b.trunk.scale.set(1 + 0.008 * br, 1, 1 + 0.008 * br);
      b.neck.rotation.set(n * low * 0.6, y * 0.25, 0); b.head.rotation.set(n * low * 0.6 + h * 0.8 + 0.03 * sin(t * 0.7), y * 0.3, 0); const w = (p) => sin(t * 0.85 - p); b.tail.rotation.set(0.05 * w(0.9), 0, 0.03 * w(1.4)); b.tail2.rotation.set(0.05 * w(1.5), 0, 0.02 * w(2)); b.tail3.rotation.set(0.05 * w(2.1), 0, 0); b.tail4.rotation.set(0.07 * w(2.7), 0, 0);
      b.fin.rotation.set(0, 0.32 * sin(t * 15) * (0.75 + 0.25 * sin(t * 0.9)), 0);
    },
    *tack(M) {
      const T = M.T, g = new T.CircleGeometry(0.68, 40); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, POOL()); m.position.y = 0.012; m.name = 'afkMount:pool'; m.renderOrder = 1; M.put(m); yield* ahead('harness');
      const cast = yield* M.skin.part([0, 1, 3]), L = Piece(), ry = (c, a, w) => ring(c, [cos(a), sin(a)], [-sin(a), cos(a)], w); void ry;
      for (const [y0, tilt] of [[0.98, 0.0], [0.76, 0.0]]) yield* strap(L, cast, (t, l) => { const a = t * 6.2832; return [[0, y0 + l * 0.017 + tilt * cos(a), -0.08], [sin(a), 0, -cos(a)]]; }, { n: 64, out: 0.01, th: 0.006, rep: 10, taut: 140, flip: true }); M.wear(finish(T, M.skin, L, stuff('harness'), 'straps')); yield;
      const h = cast([0, 0.85, -0.08], [0, 0, -1]); yield* part(M, 'mt_bag', { at: [0, 0.66, -0.08 - (h ? h.r : 0.22) - 0.05], rot: [0, Math.PI, 0], k: [0.72, 0.72, 0.62], bone: 0 });
    }
  });

  // ------------------------------------------------------------------ the two rays
  // (noise for the lightning and the cracks)
  const NOISE = 'float mH(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }\nfloat mN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mH(i), mH(i + vec2(1.0, 0.0)), f.x), mix(mH(i + vec2(0.0, 1.0)), mH(i + vec2(1.0, 1.0)), f.x), f.y); }\nfloat mF(vec2 p) { return mN(p) * 0.5 + mN(p * 2.03 + 7.1) * 0.27 + mN(p * 4.1 + 3.7) * 0.15 + mN(p * 8.3) * 0.08; }\n';
  const RAY = {
    still: 'mt_ray', wide: 2.6, tall: 0.5, low: 0.12, hover: [0.35, 1.0],
    bones: [['trunk', -1, 0, 0.25, 0.55], ['head', 0, 0, 0.28, 0.95], ['w1L', 0, 0.28, 0.27, 0.6], ['w2L', 2, 0.65, 0.23, 0.6], ['w3L', 3, 1.0, 0.24, 0.62], ['w1R', 0, -0.28, 0.27, 0.6], ['w2R', 5, -0.65, 0.23, 0.6], ['w3R', 6, -1.0, 0.24, 0.62], ['tail', 0, 0, 0.25, -0.1], ['tail2', 8, 0, 0.23, -0.5], ['tail3', 9, 0, 0.23, -0.95]],
    weigh(x, y, z) {
      const u = abs(x), o = x > 0 ? 2 : 5, a = sm(0.18, 0.5, u) * sm(1.12, 0.98, z - u * 0.02), b = sm(0.5, 0.82, u), c = sm(0.84, 1.18, u), t = sm(0.12, -0.25, z) * sm(0.32, 0.18, u), t2 = sm(-0.3, -0.7, z), t3 = sm(-0.7, -1.15, z), h = sm(0.88, 1.05, z) * (1 - a);
      return best([[1, h], [o, a * (1 - b)], [o + 1, a * b * (1 - c)], [o + 2, a * b * c], [8, (1 - a) * (1 - h) * t * (1 - t2)], [9, (1 - a) * t * t2 * (1 - t3)], [10, (1 - a) * t * t3], [0, (1 - a) * (1 - h) * (1 - t)]]);
    },
    live(K) {
      const { b, t, n, y, h } = K, p0 = b.trunk.userData.p0, w = 1.15, f = (p) => sin(t * w - p); b.trunk.position.set(0.03 * sin(t * 0.37), p0.y + 0.62 + 0.045 * sin(t * w + 2.2) + 0.03 * sin(t * 0.41), p0.z - 0.32); b.trunk.rotation.set(0.04 * sin(t * w + 0.9) + n * 0.1, y * 0.16, 0.04 * sin(t * 0.44) - y * 0.12); b.head.rotation.set(n * 0.1 + h * 0.5, y * 0.14, 0);
      const A1 = 0.13, U = 0.07; for (const [s, q] of [['L', 1], ['R', -1]]) { b['w1' + s].rotation.set(0.05 * f(-0.5), 0, q * (U + A1 * f(0))); b['w2' + s].rotation.set(0, 0, q * (U + 0.17 * f(0.8))); b['w3' + s].rotation.set(0, 0, q * (U + 0.23 * f(1.6))); }
      b.tail.rotation.set(0.04 * f(1.2), 0.05 * sin(t * 0.6), 0); b.tail2.rotation.set(0.07 * f(2), 0.08 * sin(t * 0.6 - 0.7), 0); b.tail3.rotation.set(0.1 * f(2.8), 0.11 * sin(t * 0.6 - 1.4), 0);
      const G = K.s.G, L = K.L; if (L.mist) L.mist.forEach((m, i) => { m.rotation.y = -G.rotation.y; m.position.x = m.userData.x + 0.09 * sin(t * 0.21 + i * 2.1); });
    }
  };
  const BOLT = 'float m = 1.0 - smoothstep(0.17, 0.3, l), k = 0.0; vec2 p = vec2(abs(vAt.x), vAt.z), q = p + 0.16 * (vec2(mF(vAt.xz * 3.1), mF(vAt.zx * 3.3 + 9.0)) - 0.5) * 2.0 + 0.05 * (vec2(mN(vAt.xz * 15.0), mN(vAt.zx * 17.0)) - 0.5); ';
  // thin mist under it: a few soft cards that face the viewer, lit as the ground is
  const MIST = () => own('mist', () => { const T = window.THREE, m = new T.MeshLambertMaterial({ map: canvas(256, 128, (x, w, h) => { const R = rng(5); x.clearRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const a = R() * 6.2832, d = Math.sqrt(R()), r = 14 + R() * 20, X = w / 2 + cos(a) * d * (w / 2 - 36), Y = h * 0.5 + sin(a) * d * (h * 0.5 - 36), g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } }), color: 0xb8c4d0, transparent: true, opacity: 0.42, depthWrite: false, name: 'afkMount:mist' }); m.userData.keep = true; return m; });
  A.add('brinewrack_mount', Object.assign({}, RAY, {
    // (lightning along the wings: four branching lines a side from the back outward, one or two bright at a time)
    shade: { id: 'storm', k: 0.5, pars: NOISE, color: BOLT + 'for (int i = 0; i < 4; i++) { float fi = float(i), z0 = 0.92 - fi * 0.22, ln = abs(q.y - (z0 - (q.x - 0.1) * (0.18 + 0.12 * fi) + 0.05 * sin(q.x * 9.0 + fi * 2.0))), br = abs(q.y - (z0 - 0.05 - q.x * (0.75 - 0.3 * fi))), on = pow(0.5 + 0.5 * sin(uT * (1.3 + 0.37 * fi) + fi * 2.4 + sign(vAt.x) * 1.1), 3.0), fl = 0.55 + 0.45 * step(0.35, mN(vec2(uT * 11.0, fi * 5.0))), fade = smoothstep(0.06, 0.2, p.x) * smoothstep(1.28, 0.95, p.x); k += fade * (0.28 + 1.2 * on * fl) * (smoothstep(0.013, 0.002, ln) * 1.25 + 0.16 * smoothstep(0.06, 0.0, ln) + smoothstep(0.35, 0.5, p.x) * (smoothstep(0.008, 0.001, br) * 0.8 + 0.08 * smoothstep(0.045, 0.0, br))); } c *= vec3(0.8, 0.95, 1.15); own = vec3(0.24, 0.6, 1.0) * k * m * 1.7;' },
    *tack(M) { const T = M.T, L = M.s.look.mist = []; for (const [x, y, z, w, h] of [[-0.35, 0.16, 0.3, 1.9, 0.5], [0.4, 0.14, -0.05, 2.0, 0.46], [0.0, 0.12, 0.6, 1.7, 0.4], [-0.1, 0.2, -0.4, 2.1, 0.55]]) { const g = new T.PlaneGeometry(w, h), N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); const m = new T.Mesh(g, MIST()); m.position.set(x, y, z - 0.32); m.userData.x = x; m.name = 'afkMount:mist'; m.renderOrder = 2; L.push(M.put(m)); yield; } }
  }));
  A.add('abyss_mount', Object.assign({}, RAY, {
    // (black hide, cracked: the cell walls of a noise, open and glowing only in patches, slowly breathing)
    shade: { id: 'abyssal', k: 0.5, pars: NOISE + 'float mC(vec2 p) { vec2 n = floor(p), f = fract(p), mg = vec2(0.0), mr = vec2(0.0); float md = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = vec2(mH(n + g), mH(n + g + 17.3)), r = g + o - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } } md = 8.0; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(float(i), float(j)), o = vec2(mH(n + g), mH(n + g + 17.3)), r = g + o - f; if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); } return md; }\n',
      color: 'float m = 1.0 - smoothstep(0.17, 0.3, l); vec2 w = vAt.xz + 0.09 * (vec2(mF(vAt.xz * 5.0), mF(vAt.zx * 5.0 + 4.0)) - 0.5); float e = mC(w * 4.6 + 3.0), pa = smoothstep(0.44, 0.6, mF(vAt.xz * 2.1 + 5.3)), wd = 0.012 + 0.05 * pa * mN(w * 9.0), pu = 0.75 + 0.25 * sin(uT * 0.9 + vAt.z * 3.0 + abs(vAt.x) * 2.0); float cr = smoothstep(wd, wd * 0.35, e) * (0.12 + pa), gl = 0.14 * pa * smoothstep(0.16, 0.0, e); c = mix(vec3(0.012, 0.011, 0.018), vec3(0.055, 0.045, 0.075), 1.0 - m) * (0.5 + clamp(l * 6.0, 0.0, 1.2)); own = (vec3(0.62, 0.16, 1.0) * cr * 1.7 + vec3(0.4, 0.08, 0.85) * gl) * pu * (0.2 + 0.8 * m);' }
  }));
})();
