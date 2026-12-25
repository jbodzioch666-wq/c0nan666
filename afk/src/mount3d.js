/* Depthcrawl AFK - mount3d.js (window.AFKMount): the mount that stands by the hero. Looks only: no rule reads it, it takes no part in a fight.
 *
 * WHICH: `state.settings.mount`: a mount's key (bramblewood_mount ... , war_hearth, war_thorn), 'none', or absent (then the latest one earned).
 *   AFKMount.owned(S) -> [keys], .chosen(S) -> key | null, .ready(key): it has been made (MOUNTS holds it), .name(key)
 * WHERE: SPOTS, by place (a zone, a trade): { x, z, rot } in the stage's units, behind the hero; a place without a line shows none (the trades' rooms,
 *   the house, the realm's places). The camera takes no notice of it: it may be cut by the picture's edge.
 * AFKMount.create({ T, D3, scene }) -> manager (scene3d.js)
 *     .set(key | null)            the mount wanted; made a step a frame, shown when its pictures and shaders are on the card
 *     .frame(dt, v)               each frame; v { R, cam, busy(), spot: AFKMount.spot(ctx), up: the place is there, size: the hero's height (1 a man) }
 *     .stir()                     something fell: it lifts its head and looks
 *     .info()                     { key, name, shown, x, z, box [min, max], pose, tris, readyMs, step } | null
 *     .dispose()
 *
 * A LINE OF MOUNTS: { dc: [roster, name] } a DC3D creature (its own idle, no download) or { still: a model of art/props, with a `bones(T, x, y, z)` table: a still
 * model gets bones here, their weights worked out from where a point lies }; `tall` its height in metres; `coat` the shader's change of its colours;
 * `tack(M)` what it wears (a generator: one step a frame), laid on the animal's own skin by `Skin`: rays from its middle outward, straps drawn taut over hollows,
 * bound with the weights of the skin under them, so all of it moves with the animal.
 * More of a line (both kinds unless said): `glow(x, y, z) -> [a, b, c]` (still) numbers a point for the shader (vGlow); `shade: { id, color, k, pars }` (still) GLSL on `vec3 c` (its colour),
 *   with `l` its brightness, vGlow, vAt (the point, in the model's own metres), uT (seconds), uGlow; what it writes into `vec3 own` it gives out as light, into `float steel` 0..1 how much it is bare steel, k how strongly the picture's
 *   glow takes it (AFKPost.shine). `coat` may write `own` too (coat.k, coat.pars). `eyes`: the colour of a kit's own eyeballs. `live(K)`: its own motion, K { s, b: the bones by name, rig, main, t, dt, n, y, h (the eased pose: neck down 0..1,
 *   turned, head nodded), nib, br (breath -1..1), low, L: what it keeps }; for a still model it takes the place of the horse's, for a creature it comes after. `turn`: radians, a model that
 *   doesn't look along +z. `hover`: [least, most] metres its lowest point keeps off the ground (tests). `off`: [x, z] a further step from the place (a wide one: wings). `wide`: metres, what counts for its size in place of the height.
 * tack's M: { T, skin, main (the skinned mesh), wear(mesh) a piece bound to it, put(object) a thing beside it that is not skinned (freed with it), s }.
 * AFKMount.add(key, line): a mount from another file (mount3d_more.js), any time before it is chosen. AFKMount.kit: the tools below, for such a file. */
(function () {
  'use strict';
  const U = 0.86 / 1.75, HERE = window.AFKProps, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const rng = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ------------------------------------------------------------------ where it stands
  const BACK = { x: 0.2, z: -1.5, rot: 0.95 };   // (behind the hero, its head out to the right of him; rot: the way it looks, 0 the camera, PI / 2 the foe)
  const SPOTS = {
    zone: { bramblewood: BACK, fen: BACK, saltmarrow: BACK, ashdune: BACK, rimefang: BACK, thornwild: BACK, wyrmspine: BACK, brinewrack: BACK, frostcrown: BACK,
      delvings: BACK, barrows: BACK, rustgut: BACK, crownkeep: BACK, drownchapel: BACK, necropolis: BACK, undervault: BACK, cinderthrone: BACK, abyss: BACK },
    trade: { woodcutting: { x: -0.45, z: -1.3, rot: 1 }, herbalism: BACK, fishing: { x: 2.2, z: -1.85, rot: 0.65 }, skinning: { x: 0.8, z: -1.6, rot: 0.8 } }
  };
  function spot(c) { return !c ? null : c.mode === 'fight' ? SPOTS.zone[c.zone] || null : c.mode === 'work' ? SPOTS.trade[c.trade] || null : null; }

  // ------------------------------------------------------------------ the skin of an animal, to lay things on
  // geometry's own points (as bound); only: a face counts when all its points hang mostly on these bones
  function* Skin(geo, first) {   // (first: whose weights say which bone a point belongs to, when geo's have been changed)
    const J0 = (first || geo).attributes.skinIndex, W0 = (first || geo).attributes.skinWeight;
    const P = geo.attributes.position, I = geo.index, J = geo.attributes.skinIndex, W = geo.attributes.skinWeight, nf = (I ? I.count : P.count) / 3, dom = new Uint8Array(P.count), at = (f, k) => I ? I.getX(f * 3 + k) : f * 3 + k;
    for (let i = 0; i < P.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const v = W0.getComponent(i, k); if (v > w) { w = v; b = J0.getComponent(i, k); } } dom[i] = b; if (i % 6000 === 5999) yield; }
    const X = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { X[i * 3] = P.getX(i); X[i * 3 + 1] = P.getY(i); X[i * 3 + 2] = P.getZ(i); if (i % 12000 === 11999) yield; }
    function* part(bones) {
      const ok = new Uint8Array(256), Q = new Float32Array(nf * 4), V = new Uint32Array(nf * 3); let n = 0; bones.forEach((b) => { ok[b] = 1; });
      for (let f = 0; f < nf; f++) { if (f % 6000 === 5999) yield; const a = at(f, 0), b = at(f, 1), c = at(f, 2); if (!ok[dom[a]] || !ok[dom[b]] || !ok[dom[c]]) continue; let r2 = 0;
        for (let j = 0; j < 3; j++) Q[n * 4 + j] = (X[a * 3 + j] + X[b * 3 + j] + X[c * 3 + j]) / 3; for (const q of [a, b, c]) r2 = Math.max(r2, (X[q * 3] - Q[n * 4]) ** 2 + (X[q * 3 + 1] - Q[n * 4 + 1]) ** 2 + (X[q * 3 + 2] - Q[n * 4 + 2]) ** 2); Q[n * 4 + 3] = r2 * 1.02; V[n * 3] = a; V[n * 3 + 1] = b; V[n * 3 + 2] = c; n++; }
      // the outermost place a ray from o along d meets: { r, i: the nearest of the face's points } | null
      return (o, d) => {
        const o0 = o[0], o1 = o[1], o2 = o[2], d0 = d[0], d1 = d[1], d2 = d[2]; let best = 0, bi = -1;
        for (let f = 0, k = 0; f < n; f++, k += 4) {
          const x = Q[k] - o0, y = Q[k + 1] - o1, z = Q[k + 2] - o2, t = x * d0 + y * d1 + z * d2; if (t < 0 || x * x + y * y + z * z - t * t > Q[k + 3]) continue;
          const a = V[f * 3] * 3, b = V[f * 3 + 1] * 3, c = V[f * 3 + 2] * 3, ax = X[a], ay = X[a + 1], az = X[a + 2], e0 = X[b] - ax, e1 = X[b + 1] - ay, e2 = X[b + 2] - az, g0 = X[c] - ax, g1 = X[c + 1] - ay, g2 = X[c + 2] - az;
          const px = d1 * g2 - d2 * g1, py = d2 * g0 - d0 * g2, pz = d0 * g1 - d1 * g0, det = e0 * px + e1 * py + e2 * pz; if (Math.abs(det) < 1e-14) continue;
          const sx = o0 - ax, sy = o1 - ay, sz = o2 - az, u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-4 || u > 1.0001) continue;
          const vx = sy * e2 - sz * e1, vy = sz * e0 - sx * e2, vz = sx * e1 - sy * e0, v = (d0 * vx + d1 * vy + d2 * vz) / det; if (v < -1e-4 || u + v > 1.0001) continue;
          const r = (g0 * vx + g1 * vy + g2 * vz) / det; if (r > best) { best = r; bi = (u > 0.5 ? b : v > 0.5 ? c : a) / 3; }
        } return bi < 0 ? null : { r: best, i: bi };
      };
    }
    return { P, J, W, dom, part };
  }
  // a piece laid together: points, uvs, faces, and the skin point each hangs on
  function Piece() { return { p: [], uv: [], ix: [], on: [] }; }
  function finish(T, S, q, mat, name) {
    const g = new T.BufferGeometry(), n = q.on.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const o = q.on[i]; if (typeof o === 'number') { si[i * 4 + k] = S.J.getComponent(o, k); sw[i * 4 + k] = S.W.getComponent(o, k); } else { si[i * 4 + k] = o[k] ? o[k][0] : 0; sw[i * 4 + k] = o[k] ? o[k][1] : 0; } }
    g.setAttribute('position', new T.Float32BufferAttribute(q.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(q.uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setIndex(q.ix);
    if (q.n) g.setAttribute('normal', new T.Float32BufferAttribute(q.n, 3)); else g.computeVertexNormals();
    const m = new T.SkinnedMesh(g, mat); m.name = 'afkMount:' + name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
  }
  // a row of radii drawn taut: what lies in a hollow is lifted to the straight line between its neighbours (o, d: each ray)
  function taut(R, loop, rounds) {
    const n = R.length, a = new Array(3), b = new Array(3); for (let k = 0; k < (rounds || 60); k++) for (let i = loop ? 0 : 1; i < (loop ? n : n - 1); i++) {
      const p = R[(i + n - 1) % n], q = R[(i + 1) % n], c = R[i]; for (let j = 0; j < 3; j++) { a[j] = p.o[j] + p.d[j] * p.r; b[j] = q.o[j] + q.d[j] * q.r; } const m = ((a[0] + b[0]) / 2 - c.o[0]) * c.d[0] + ((a[1] + b[1]) / 2 - c.o[1]) * c.d[1] + ((a[2] + b[2]) / 2 - c.o[2]) * c.d[2]; if (m > c.r) c.r = m; } return R;
  }
  // a strap: ray(t, lane) -> [o, d] for t 0..1 along it, lane -1..1 across it; w its rows, out how far it lies off the skin, th its own thickness
  function* strap(q, cast0, ray, o) {
    const cast = o.most ? (a, b) => { const h = cast0(a, b); if (h) h.r = Math.min(h.r, o.most); return h; } : cast0;
    const n = o.n || 48, L = 4, rows = []; for (let l = 0; l < L; l++) { const R = []; for (let i = 0; i <= n; i++) { const r = ray(i / n, l / (L - 1) * 2 - 1), h = cast(r[0], r[1]); R.push({ o: r[0], d: r[1], r: h ? h.r : -1, i: h ? h.i : -1 }); if (i % 8 === 7) yield; }
      for (let i = 0; i <= n; i++) if (R[i].r < 0) { let k = 1; while (k <= n && !(R[i - k] && R[i - k].i >= 0) && !(R[i + k] && R[i + k].i >= 0)) k++; const s = R[i - k] && R[i - k].i >= 0 ? R[i - k] : R[i + k]; if (!s) return; R[i].r = s.r; R[i].i = s.i; } rows.push(taut(R, false, o.taut)); }
    const base = q.on.length, m = L + 2, put = (c, off, u, v) => { for (let j = 0; j < 3; j++) q.p.push(c.o[j] + c.d[j] * (c.r + off)); q.uv.push(u, v); q.on.push(c.i); };
    for (let i = 0; i <= n; i++) { const u = i / n * (o.rep || 6), f = o.out || 0.002; put(rows[0][i], f - 0.002, u, 0); for (let l = 0; l < L; l++) put(rows[l][i], f + (o.th || 0.003), u, 0.06 + 0.88 * l / (L - 1)); put(rows[L - 1][i], f - 0.002, u, 1); }
    for (let i = 0; i < n; i++) for (let l = 0; l < m - 1; l++) { const a = base + i * m + l, b = a + m; if (o.flip) q.ix.push(a, b, a + 1, a + 1, b, b + 1); else q.ix.push(a, a + 1, b, b, a + 1, b + 1); }
    return rows;
  }
  // a cloth over the back: rows i along the animal (z), columns j round it (angle), its hem folded under
  function* cloth(q, cast, o) {
    const nz = o.nz || 26, na = o.na || 44, G = [];
    for (let i = 0; i <= nz; i++) { const z = mix(o.z[0], o.z[1], i / nz), R = []; for (let j = 0; j <= na; j++) { const a = (j / na * 2 - 1) * o.round(i / nz), O = [o.mid(z), o.y, z], d = [Math.sin(a), Math.cos(a), 0], h = cast(O, d); R.push({ o: O, d, r: h ? h.r : 0, i: h ? h.i : 0 }); if (j % 12 === 11) yield; } for (let j = 1; j <= na; j++) if (!R[j].r) { R[j].r = R[j - 1].r; R[j].i = R[j - 1].i; } G.push(taut(R, false, 20)); yield; }
    // (smoothed over itself, never into the skin)
    for (let k = 0; k < 4; k++) for (let i = 0; i <= nz; i++) for (let j = 1; j < na; j++) { const c = G[i][j], m = (G[i][j - 1].r + G[i][j + 1].r + (G[i - 1] || G[i])[j].r + (G[i + 1] || G[i])[j].r) / 4; c.r = Math.max(c.r, m); }
    yield; const base = q.on.length, w = na + 3, put = (c, off, u, v) => { for (let j = 0; j < 3; j++) q.p.push(c.o[j] + c.d[j] * (c.r + off)); q.uv.push(u, v); q.on.push(c.i); };
    for (let i = -1; i <= nz + 1; i++) { const R = G[Math.max(0, Math.min(nz, i))], e = i < 0 || i > nz; for (let j = -1; j <= na + 1; j++) { const c = R[Math.max(0, Math.min(na, j))], h = e || j < 0 || j > na, sag = 0.0016 * Math.sin(i * 0.9) * Math.pow(Math.abs(j / na * 2 - 1), 3); put(c, h ? -0.004 : o.out + sag, Math.max(0, Math.min(1, i / nz)), Math.max(0, Math.min(1, j / na))); } }
    for (let i = 0; i < nz + 2; i++) for (let j = 0; j < w - 1; j++) { const a = base + i * w + j, b = a + w; q.ix.push(a, b, a + 1, a + 1, b, b + 1); } return G;
  }

  // ------------------------------------------------------------------ the stuffs: drawn once, kept
  const KEPT = {};
  function canvas(w, h, fn) { const T = window.THREE, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }), g = fn(x, w, h); const t = new T.CanvasTexture(c); if (g) t.userData.weave = grain(x, w, h, ...g); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; }
  function* grain(x, w, h, seed, a, step) { const R = rng(seed); for (let y = 0; y < h; y += 64) { const im = x.getImageData(0, y, w, 64), d = im.data; for (let i = 0; i < 64; i++) for (let j = 0; j < w; j++) { const k = 1 + (R() - 0.5) * a + (step ? ((j % step < step / 2) === (i % step < step / 2) ? a * 0.35 : -a * 0.35) : 0), q = (i * w + j) * 4; d[q] *= k; d[q + 1] *= k; d[q + 2] *= k; } x.putImageData(im, 0, y); yield; } }
  const STUFF = {
    // oiled bridle leather, two rows of waxed stitches
    leather() { return new window.THREE.MeshStandardMaterial({ map: canvas(256, 64, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#24130a'); g.addColorStop(0.14, '#573119'); g.addColorStop(0.5, '#6b3e20'); g.addColorStop(0.86, '#573119'); g.addColorStop(1, '#24130a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(28,13,6,0.75)'; x.lineWidth = 2; for (const y of [13, 51]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } x.strokeStyle = '#c9a878'; x.lineWidth = 2.2; x.setLineDash([9, 7]); for (const y of [13, 51]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } return [5, 0.22]; }), roughness: 0.58, name: 'afkMount:leather' }); },
    // green felt, a cream border, a bramble with leaves and berries worked in wool along it. u: along the animal, v: over its back from hem to hem
    bramble() { return new window.THREE.MeshStandardMaterial({ map: canvas(512, 1024, (x, w, h) => {
      x.fillStyle = '#26361f'; x.fillRect(0, 0, w, h); const e = 62, R = rng(41);
      x.fillStyle = '#18231a'; x.fillRect(0, 0, w, e); x.fillRect(0, h - e, w, e); x.fillRect(0, 0, e, h); x.fillRect(w - e, 0, e, h);
      x.strokeStyle = '#c8b68c'; x.lineWidth = 7; x.strokeRect(6, 6, w - 12, h - 12); x.lineWidth = 4; x.strokeRect(e, e, w - 2 * e, h - 2 * e);
      const leaf = (a, b, r, s) => { x.save(); x.translate(a, b); x.rotate(r); x.fillStyle = R() < 0.3 ? '#8a5a2c' : '#7f9a55'; for (const q of [-0.95, 0, 0.95]) { x.save(); x.rotate(q); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(s * 0.45, -s * 0.5, 0, -s * (q ? 0.85 : 1.1)); x.quadraticCurveTo(-s * 0.45, -s * 0.5, 0, 0); x.fill(); x.strokeStyle = 'rgba(24,34,16,0.6)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -s * 0.8); x.stroke(); x.restore(); } x.restore(); };
      const run = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, y = (t) => 11 * Math.sin(t / 26); x.strokeStyle = '#9c6b45'; x.lineWidth = 4.5; x.beginPath(); for (let t = 0; t <= L; t += 4) x.lineTo(ax + dx * t - dy * y(t), ay + dy * t + dx * y(t)); x.stroke();
        for (let t = 20, k = 0; t < L - 12; t += 27, k++) { const s = k & 1 ? 1 : -1, X = ax + dx * t - dy * y(t), Y = ay + dy * t + dx * y(t), r = Math.atan2(dy, dx) + (s > 0 ? Math.PI * 0.8 : 0.2 * Math.PI); if (k % 4 === 3) { x.fillStyle = '#a02c3c'; for (const q of [[0, 0], [6, 3], [2, 7], [-3, 4]]) { x.beginPath(); x.arc(X + q[0] - dy * s * 8, Y + q[1] + dx * s * 8, 4.2, 0, 6.3); x.fill(); } } else leaf(X, Y, r, 21); } };
      const c = e / 2 + 3; run(c, e, c, h - e); run(w - c, e, w - c, h - e); run(e, c, w - e, c); run(e, h - c, w - e, h - c); return [9, 0.3, 4]; }), roughness: 0.95, name: 'afkMount:felt' }); },
    // three-lobed bramble leaves, two to a picture, cut out
    leaves() { const T = window.THREE, m = new T.MeshStandardMaterial({ map: canvas(256, 128, (x) => { x.fillStyle = 'rgba(52,72,34,0.01)'; x.fillRect(0, 0, 256, 128); const R = rng(17); for (let q = 0; q < 2; q++) for (const a of [-1.05, 1.05, 0]) { x.save(); x.translate(q * 128 + 64, 116); x.rotate(a); const l = a ? 70 : 104, w = a ? 22 : 30, g = x.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, q ? '#5f4a22' : '#3b5626'); g.addColorStop(0.5, q ? '#8a6a30' : '#587a37'); g.addColorStop(1, q ? '#6e3f20' : '#46642c'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0);
      for (const s of [1, -1]) for (let i = 1; i <= 9; i++) { const t = s > 0 ? i / 9 : 1 - i / 9, k = Math.sin(Math.pow(t, 0.75) * Math.PI) * w + 1; x.lineTo(s * k * 1.12, -l * t + 4); x.lineTo(s * k * 0.9, -l * t - 1); } x.fill(); x.strokeStyle = 'rgba(190,200,140,0.5)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l * 0.95); for (let i = 2; i < 8; i++) { const y = -l * i / 9; x.moveTo(0, y); x.lineTo(w * 0.6, y - 9); x.moveTo(0, y); x.lineTo(-w * 0.6, y - 9); } x.stroke(); x.restore(); void R; } }), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.7, name: 'afkMount:leaves' }); return m; },
    vine() { return new window.THREE.MeshStandardMaterial({ color: 0x4a2f24, roughness: 0.8, name: 'afkMount:vine' }); },
    brass() { return new window.THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.38, metalness: 0.62, name: 'afkMount:brass' }); }
  };
  Object.assign(STUFF, {
    // (the same leather in other dyes)
    black() { const m = STUFF.leather(); m.color.set(0x34302f); m.name = 'afkMount:black'; return m; }, grey() { const m = STUFF.leather(); m.color.set(0xa8a4a0); m.roughness = 0.8; m.name = 'afkMount:grey'; return m; }, tan() { const m = STUFF.leather(); m.color.set(0xd8b088); m.name = 'afkMount:tan'; return m; },
    iron() { return new window.THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.45, metalness: 0.62, name: 'afkMount:iron' }); }, silver() { return new window.THREE.MeshStandardMaterial({ color: 0xb4bac2, roughness: 0.32, metalness: 0.62, name: 'afkMount:silver' }); },
    thornvine() { return new window.THREE.MeshStandardMaterial({ color: 0x1e100e, roughness: 0.75, name: 'afkMount:thornvine' }); }, redleaves() { const m = STUFF.leaves(); m.color.set(0xb0505a); m.name = 'afkMount:redleaves'; return m; },
    // slate-blue wool with woven bands of the north: zigzags, lozenges, small stars
    frost() { return new window.THREE.MeshStandardMaterial({ map: canvas(512, 1024, (x, w, h) => { x.fillStyle = '#33475c'; x.fillRect(0, 0, w, h); const band = (y0, k) => { x.save(); x.translate(0, y0); x.fillStyle = '#1f2d40'; x.fillRect(0, 0, w, 96); x.strokeStyle = '#d6dbe0'; x.fillStyle = '#d6dbe0'; x.lineWidth = 5; for (const y of [5, 91]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } x.lineWidth = 4.5; for (const o of [0, 1]) { x.beginPath(); for (let i = 0; i <= 16; i++) x.lineTo(i * 32, 48 + (i % 2 === o ? 32 : -32)); x.stroke(); }
        for (let i = 0; i < 16; i++) { const cx = i * 32 + 16; x.save(); x.translate(cx + 16, 48); x.rotate(Math.PI / 4); x.fillStyle = i % 2 ? '#a8433c' : '#d6dbe0'; x.fillRect(-7, -7, 14, 14); x.restore(); } x.restore(); void k; }; band(14); band(h - 110); band(h / 2 - 48 - 190); band(h / 2 - 48 + 190); x.strokeStyle = '#d6dbe0'; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12); return [31, 0.34, 6]; }), roughness: 0.96, name: 'afkMount:frost' }); },
    // near-black wool, a thorn runner in dull silver thread
    thorn() { return new window.THREE.MeshStandardMaterial({ map: canvas(512, 1024, (x, w, h) => { x.fillStyle = '#1d1418'; x.fillRect(0, 0, w, h); x.fillStyle = '#331419'; const e = 58; x.fillRect(0, 0, w, e); x.fillRect(0, h - e, w, e); x.fillRect(0, 0, e, h); x.fillRect(w - e, 0, e, h); x.strokeStyle = '#8f8a86'; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10); x.lineWidth = 3; x.strokeRect(e, e, w - 2 * e, h - 2 * e);
        const run = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, y = (t) => 10 * Math.sin(t / 22); x.strokeStyle = '#a8a29c'; x.lineWidth = 4; x.beginPath(); for (let t = 0; t <= L; t += 4) x.lineTo(ax + dx * t - dy * y(t), ay + dy * t + dx * y(t)); x.stroke(); for (let t = 12, k = 0; t < L - 8; t += 17, k++) { const q = k & 1 ? 1 : -1, X = ax + dx * t - dy * y(t), Y = ay + dy * t + dx * y(t); x.fillStyle = '#a8a29c'; x.beginPath(); x.moveTo(X - dx * 5, Y - dy * 5); x.lineTo(X + dx * 5, Y + dy * 5); x.lineTo(X + dx * 9 - dy * q * 14, Y + dy * 9 + dx * q * 14); x.fill(); } };
        const c = e / 2 + 2; run(c, e, c, h - e); run(w - c, e, w - c, h - e); run(e, c, w - e, c); run(e, h - c, w - e, h - c); return [13, 0.32, 4]; }), roughness: 0.95, name: 'afkMount:thorn' }); },
    // a grave cloth: old linen gone grey, stains, a border worn to threads
    shroud() { return new window.THREE.MeshStandardMaterial({ map: canvas(512, 1024, (x, w, h) => { x.fillStyle = '#5b5a55'; x.fillRect(0, 0, w, h); const R = rng(77); for (let i = 0; i < 90; i++) { const a = R() * w, b = R() * h, q = 20 + R() * 90, g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, R() < 0.55 ? 'rgba(38,36,32,0.22)' : 'rgba(150,148,138,0.16)'); g.addColorStop(1, 'rgba(60,58,52,0)'); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); } x.strokeStyle = 'rgba(30,34,40,0.85)'; x.lineWidth = 16; x.strokeRect(34, 34, w - 68, h - 68); x.strokeStyle = 'rgba(170,166,150,0.7)'; x.lineWidth = 3; x.strokeRect(20, 20, w - 40, h - 40); x.strokeRect(50, 50, w - 100, h - 100);
        x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 240; i++) { const a = R() * w, b = R() < 0.5 ? R() * 70 : h - R() * 70; x.fillStyle = 'rgba(92,90,84,0.55)'; x.fillRect(a, b, 2 + R() * 7, 3 + R() * 9); } return [19, 0.4, 4]; }), roughness: 1, name: 'afkMount:shroud' }); },
    // sea-worn canvas in stripes, a rope hem
    sail() { return new window.THREE.MeshStandardMaterial({ map: canvas(512, 1024, (x, w, h) => { x.fillStyle = '#b3a67f'; x.fillRect(0, 0, w, h); x.fillStyle = '#2f5a62'; for (let i = 0; i < 6; i++) x.fillRect(0, 70 + i * 160, w, 76); x.strokeStyle = '#7a6238'; x.lineWidth = 26; x.strokeRect(13, 13, w - 26, h - 26); x.strokeStyle = '#a98d56'; x.lineWidth = 5; x.setLineDash([12, 9]); x.strokeRect(13, 13, w - 26, h - 26); x.setLineDash([]); const R = rng(5); for (let i = 0; i < 60; i++) { const a = R() * w, b = R() * h, q = 20 + R() * 70, g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, 'rgba(40,46,40,0.2)'); g.addColorStop(1, 'rgba(40,46,40,0)'); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); } return [23, 0.32, 4]; }), roughness: 0.95, name: 'afkMount:sail' }); },
    // hammered dark steel, brighter where it is rubbed, a rolled edge; u across, v along
    plate() { return new window.THREE.MeshStandardMaterial({ map: canvas(256, 256, (x, w, h) => { x.fillStyle = '#8a8d92'; x.fillRect(0, 0, w, h); const R = rng(9); for (let i = 0; i < 260; i++) { const a = R() * w, b = R() * h, q = 5 + R() * 15, g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, R() < 0.5 ? 'rgba(40,42,48,0.2)' : 'rgba(210,214,220,0.16)'); g.addColorStop(1, 'rgba(120,120,120,0)'); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); } x.strokeStyle = 'rgba(225,228,234,0.35)'; x.lineWidth = 0.8; for (let i = 0; i < 70; i++) { const a = R() * w, b = R() * h; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (R() - 0.5) * 46, b + (R() - 0.5) * 12); x.stroke(); } return [3, 0.12]; }), color: 0x8a8c94, roughness: 0.4, metalness: 0.68, name: 'afkMount:plate' }); }
  });
  const stuff = (k) => KEPT[k] || (KEPT[k] = STUFF[k]());
  // (made ahead, its grain worked in a band a step)
  function* ahead(k) { yield; const t = stuff(k).map, w = t && t.userData.weave; yield; if (w) { delete t.userData.weave; yield* w; } }

  // a DC3D kit's own colours changed: `glsl` works on `vec3 c` (its colour) with vCoat (`of`'s two numbers) and vAt (the point as bound)
  const UT = { value: 0 };   // (seconds, one for all of them)
  function recolour(m, id, glsl, k, pars) {
    const one = (mt) => { const c = mt.clone(), was = mt.onBeforeCompile, ck = mt.customProgramCacheKey ? mt.customProgramCacheKey() : ''; c.onBeforeCompile = (sh, r) => { if (was) was.call(mt, sh, r); sh.uniforms.uT = UT; sh.vertexShader = 'attribute vec2 aCoat;\nvarying vec2 vCoat;\nvarying vec3 vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCoat = aCoat; vAt = position;');
      sh.fragmentShader = 'uniform float uT;\nvarying vec2 vCoat;\nvarying vec3 vAt;\n' + (pars || '') + '\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += own;').replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 own = vec3(0.0); { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); ' + glsl + ' diffuseColor.rgb = c; }'); }; c.customProgramCacheKey = () => ck + '|afkMount:' + id; c.name = 'afkMount:' + id; if (k && window.AFKPost) window.AFKPost.shine(c, k, 'own'); return c; };
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); m.userData.afkOwn = true;
  }

  // a still model's shader: its line's `shade`
  function shaded(mt, s, q) {
    mt.onBeforeCompile = (sh) => { sh.uniforms.uGlow = s.glow; sh.uniforms.uT = UT; sh.vertexShader = 'attribute vec3 aGlow;\nvarying vec3 vGlow, vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlow = aGlow; vAt = position;');
      sh.fragmentShader = 'uniform float uGlow, uT;\nvarying vec3 vGlow, vAt;\n' + (q.pars || '') + '\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += own;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = max(metalnessFactor, steel * 0.7); roughnessFactor = mix(roughnessFactor, 0.36, steel);').replace('#include <color_fragment>', '#include <color_fragment>\n  float steel = 0.0; vec3 own = vec3(0.0); { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); ' + q.color + ' diffuseColor.rgb = c; }'); };
    mt.customProgramCacheKey = () => 'afkMount:' + q.id; if (q.k && window.AFKPost) window.AFKPost.shine(mt, q.k, 'own');
  }

  // ------------------------------------------------------------------ the mounts
  // the saddle (art/props/mt_saddle.js) set on a back: its flaps bent to lie against the animal, all of it on the bones of the back's middle
  function* saddle(M, o) {
    const T = M.T, wait = HERE && HERE.load('mt_saddle'); let got = 0; if (!wait) return; wait.then((g) => { got = g || -1; }); while (!got) yield 'wait'; if (got === -1) return;
    let me = null; got.traverse((m) => { if (m.isMesh) me = me || m; }); const src = me.geometry, P = src.attributes.position, n = P.count, p = new Float32Array(n * 3), k = o.k; let chan = 9; const at = (i) => [P.getX(i) * k * (o.wide || 1), P.getY(i) * k, P.getZ(i) * k];
    for (let i = 0; i < n; i++) { const q = at(i); if (Math.abs(q[0]) < 0.012 && Math.abs(q[2]) < 0.04) chan = Math.min(chan, q[1]); }
    const top = o.top, y0 = top + (o.up || 0) - chan, NY = 14, NZ = 10, inn = [], body = []; yield;
    // how far each side's lining stands from the middle, and how far the animal does there: the flap is moved by the difference
    const zb = o.k * 0.34, yb = [0, chan], cell = (y, z) => [Math.max(0, Math.min(NY - 1, (y - yb[0]) / (yb[1] - yb[0]) * (NY - 1))), Math.max(0, Math.min(NZ - 1, (z + zb) / (2 * zb) * (NZ - 1)))];
    for (let s = 0; s < 2; s++) { inn.push(new Float32Array(NY * NZ).fill(9)); body.push(new Float32Array(NY * NZ).fill(-1)); }
    for (let i = 0; i < n; i++) { const q = at(i); if (q[1] > chan) continue; const c = cell(q[1], q[2]), a = Math.round(c[0]) * NZ + Math.round(c[1]), s = q[0] < 0 ? 0 : 1; inn[s][a] = Math.min(inn[s][a], Math.abs(q[0])); }
    for (let s = 0; s < 2; s++) for (let a = 0; a < NY * NZ; a++) { const y = y0 + yb[1] * Math.floor(a / NZ) / (NY - 1), z = o.z + (a % NZ / (NZ - 1) * 2 - 1) * zb, h = o.cast([o.mid(z), y, z], [s ? 1 : -1, 0, 0]); body[s][a] = h ? h.r + o.out : -1; if (a % 10 === 9) yield; }
    const D = [0, 1].map((s) => { let d = new Float32Array(NY * NZ), w = new Float32Array(NY * NZ); for (let a = 0; a < d.length; a++) if (inn[s][a] < 9 && body[s][a] > 0) { d[a] = body[s][a] - inn[s][a]; w[a] = 1; }
      for (let k2 = 0; k2 < 12; k2++) { const e = d.slice(), f = w.slice(); for (let a = 0; a < d.length; a++) { const y = Math.floor(a / NZ), z = a % NZ; let t = w[a] * 2 * d[a], c = w[a] * 2; for (const q of [[y - 1, z], [y + 1, z], [y, z - 1], [y, z + 1]]) if (q[0] >= 0 && q[0] < NY && q[1] >= 0 && q[1] < NZ) { const b = q[0] * NZ + q[1]; t += w[b] * d[b]; c += w[b]; } if (c) { e[a] = t / c; f[a] = Math.max(w[a], Math.min(1, c / 6)); } } d = e; w = f; } return d; });
    const ox = o.mid(o.z); for (let i = 0; i < n; i++) { const q = at(i), s = q[0] < 0 ? 0 : 1, c = cell(q[1], q[2]), a = Math.floor(c[0]), b = Math.floor(c[1]), u = c[0] - a, v = c[1] - b, a1 = Math.min(NY - 1, a + 1), b1 = Math.min(NZ - 1, b + 1), g = D[s];
      const d = mix(mix(g[a * NZ + b], g[a * NZ + b1], v), mix(g[a1 * NZ + b], g[a1 * NZ + b1], v), u) * sm(0.004, 0.03, Math.abs(q[0])) * sm(chan + 0.05, chan + 0.012, q[1]); p[i * 3] = ox + q[0] + (s ? d : -d); p[i * 3 + 1] = y0 + q[1]; p[i * 3 + 2] = o.z + q[2]; } yield;
    const g = new T.BufferGeometry(), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.bones.forEach((b, j) => { si[i * 4 + j] = b[0]; sw[i * 4 + j] = b[1]; });
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('uv', new T.BufferAttribute(src.attributes.uv.array, 2, true)); g.setIndex(new T.BufferAttribute(src.index.array, 1)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setAttribute('normal', new T.BufferAttribute(src.attributes.normal.array, 3, true));
    const mk = 'saddle:' + (o.mat || ''), mt = KEPT[mk] || (KEPT[mk] = me.material.clone()); if (o.mat) mt.color.set(o.mat); const m = new T.SkinnedMesh(g, mt); m.name = 'afkMount:saddle'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; M.wear(m); yield;
  }

  // a thorn: a thin bent cone on the piece q
  function spike(q, T, at, d, len, r, on) { const X = new T.Vector3(0.31, 0.9, 0.17).cross(d).normalize(), Y = d.clone().cross(X), b = q.on.length, N = 6; for (const [t, k] of [[0, 1], [0.45, 0.5]]) for (let i = 0; i < N; i++) { const a = i / N * 6.2832, v = at.clone().addScaledVector(d, len * t).addScaledVector(X, r * k * Math.cos(a) + len * t * t * 0.3).addScaledVector(Y, r * k * Math.sin(a)); q.p.push(v.x, v.y, v.z); q.uv.push(0, 0); q.on.push(on); } const v = at.clone().addScaledVector(d, len).addScaledVector(X, len * 0.3); q.p.push(v.x, v.y, v.z); q.uv.push(0, 0); q.on.push(on);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; q.ix.push(b + i, b + j, b + N + i, b + N + i, b + j, b + N + j, b + N + i, b + N + j, b + 2 * N); } }
  // a boss: a low dome on the skin at a ray's end
  function dome(q, T, h, r, up, high) { const b0 = q.on.length, N = new T.Vector3(...h.d), X = new T.Vector3(0, 1, 0.01).cross(N).normalize(), Y = N.clone().cross(X), C = new T.Vector3(...h.o).addScaledVector(N, h.r + up); for (let i = 0; i <= 5; i++) for (let j = 0; j <= 14; j++) { const e = i / 5 * 1.5, f = j / 14 * 6.2832, v = C.clone().addScaledVector(X, r * Math.sin(e) * Math.cos(f)).addScaledVector(Y, r * Math.sin(e) * Math.sin(f)).addScaledVector(N, r * (high || 0.42) * Math.cos(e)); q.p.push(v.x, v.y, v.z); q.uv.push(0, 0); q.on.push(h.i); if (i && j) { const a = b0 + i * 15 + j; q.ix.push(a - 16, a - 1, a - 15, a - 15, a - 1, a); } } }
  // straps round any body. A hoop: { c: a point inside, a, b: two axes (the angle runs from b toward a), n: across the strap, from, to: angles, w: half its width, on: the bones it may lie on, and strap's own numbers };
  // its middle is put between the two sides of the body first (`fix`: not). studs: [angles, size]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  function* hoops(M, L, B, list) {
    const S = M.skin, T = M.T, cache = {}; for (const h of list) {
      const key = h.on.join(), cast = cache[key] || (cache[key] = yield* S.part(h.on)), a = unit(h.a), b = unit(h.b), n = unit(h.n), c = h.c.slice(); if (!h.fix) { const p = cast(c, a), q = cast(c, a.map((v) => -v)); if (p && q) for (let j = 0; j < 3; j++) c[j] += a[j] * (p.r - q.r) / 2; }
      const way = (t) => [0, 1, 2].map((j) => a[j] * Math.sin(t) + b[j] * Math.cos(t)), from = h.from === undefined ? 0 : h.from, to = h.to === undefined ? 6.28319 : h.to;
      yield* strap(L, cast, (t, l) => { const e = h.bow ? h.bow * Math.pow(Math.abs(t * 2 - 1), 1.6) : 0; return [[0, 1, 2].map((j) => c[j] + n[j] * (l * h.w + e)), way(mix(from, to, t))]; }, Object.assign({ rep: 8, flip: dot(cross(a, b), n) < 0 }, h, { n: h.many || 56 })); yield;
      if (h.studs) for (const t of h.studs[0]) { const e = h.bow ? h.bow * Math.pow(Math.abs((t - from) / (to - from) * 2 - 1), 1.6) : 0, o = [0, 1, 2].map((j) => c[j] + n[j] * e), d = way(t), g = cast(o, d); if (g) dome(B, T, { o, d, r: Math.min(g.r, h.most || 9), i: g.i }, h.studs[1], (h.out || 0.002) + (h.th || 0.003)); }
    } return cache;
  }
  // the middle line of a body along z, between its two sides: mid(z)
  function* middle(cast, y, z0, z1) { const n = 40, m = []; for (let i = 0; i <= n; i++) { const z = mix(z0, z1, i / n), a = cast([0, y, z], [1, 0, 0]), b = cast([0, y, z], [-1, 0, 0]); m.push(a && b ? (a.r - b.r) / 2 : null); if (i % 5 === 4) yield; } const f = m.find((v) => v !== null) || 0; for (let i = 0; i <= n; i++) if (m[i] === null) m[i] = i ? m[i - 1] : f; return (z) => { const t = Math.max(0, Math.min(n - 0.001, (z - z0) / (z1 - z0) * n)), i = Math.floor(t); return mix(m[i], m[i + 1], t - i); }; }

  // steel laid on a body: rays by u -1..1 (across) and v 0..1 (along), `lames` bands of it, each over the next, their edges rolled
  function* plate(q, cast, o) {
    const nu = o.nu || 28, nv = o.nv || 24, G = []; for (let j = 0; j <= nv; j++) { const R = []; for (let i = 0; i <= nu; i++) { const [a, d] = o.ray(i / nu * 2 - 1, j / nv), h = cast(a, d); R.push({ o: a, d, r: h ? h.r : -1, i: h ? h.i : -1 }); if (i % 8 === 7) yield; } for (let i = 0; i <= nu; i++) if (R[i].r < 0) { let k = 1; while (k <= nu && !(R[i - k] && R[i - k].i >= 0) && !(R[i + k] && R[i + k].i >= 0)) k++; const c = R[i - k] && R[i - k].i >= 0 ? R[i - k] : R[i + k]; if (!c) return; R[i].r = c.r; R[i].i = c.i; } G.push(taut(R, false, 80)); }
    for (let k = 0; k < 6; k++) for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) { const c = G[j][i]; c.r = Math.max(c.r, (G[j - 1][i].r + G[j + 1][i].r + G[j][i - 1].r + G[j][i + 1].r) / 4); } yield;
    const L = o.lames || 1, put = (c, off, u, v) => { for (let j = 0; j < 3; j++) q.p.push(c.o[j] + c.d[j] * (c.r + off)); q.uv.push(u, v); q.on.push(c.i); }, rows = [];
    for (let l = 0; l < L; l++) { const a = l / L * nv, b = (l + 1) / L * nv, K = 5, base = q.on.length, w = nu + 3; for (let k = -1; k <= K + 1; k++) { const e = k < 0 || k > K, f = Math.max(0, Math.min(1, k / K)), y = mix(a, b, f), j = Math.min(nv - 1, Math.floor(y)), t = y - j;
        for (let i = -1; i <= nu + 1; i++) { const ii = Math.max(0, Math.min(nu, i)), c0 = G[j][ii], c1 = G[j + 1][ii], side = i < 0 || i > nu, c = { o: [0, 1, 2].map((n) => mix(c0.o[n], c1.o[n], t)), d: [0, 1, 2].map((n) => mix(c0.d[n], c1.d[n], t)), r: mix(c0.r, c1.r, t), i: t < 0.5 ? c0.i : c1.i }; const roll = ii < 2 || ii > nu - 2 || f > 0.9 ? o.th * 0.6 : 0; put(c, side || e ? -0.002 : o.out + o.th * (0.4 + f * (L > 1 ? 1.4 : 0.2)) + roll, (ii / nu) * (o.rep || 2), l * 0.37 + f * 0.33); } }
      for (let k = 0; k < K + 2; k++) for (let i = 0; i < w - 1; i++) { const A = base + k * w + i, Bb = A + w; if (o.flip) q.ix.push(A, A + 1, Bb, Bb, A + 1, Bb + 1); else q.ix.push(A, Bb, A + 1, A + 1, Bb, Bb + 1); } rows.push(base); yield; }
    return G;
  }
  // fire on a mount: tongues of flame that rise from points of its skin (at: [[point, size], ...]), sparks among them. Cards that face the camera, drawn as light (additive)
  function flames(M, at) {
    const T = M.T, n = at.length, g = new T.InstancedBufferGeometry(), R = rng(31), P = new Float32Array(n * 3), S = new Float32Array(n * 4); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = n;
    at.forEach((q, i) => { S[i * 4] = R() * 40; S[i * 4 + 1] = q[1] * (0.75 + R() * 0.5); S[i * 4 + 2] = 0.75 + R() * 0.6; S[i * 4 + 3] = q[2] ? 1 : 0; }); const pa = new T.InstancedBufferAttribute(P, 3); pa.setUsage(T.DynamicDrawUsage); g.setAttribute('aAt', pa); g.setAttribute('aS', new T.InstancedBufferAttribute(S, 4));
    const m = new T.Mesh(g, new T.ShaderMaterial({ name: 'afkMount:fire', transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: UT },
      vertexShader: 'attribute vec3 aAt; attribute vec4 aS; uniform float uT; varying vec2 vUv; varying vec3 vS;\nvoid main(){ float k = length(modelMatrix[0].xyz), t = fract(uT*aS.z*0.55 + aS.x); vUv = uv; vS = vec3(aS.x, t, aS.w); vec4 p = viewMatrix*modelMatrix*vec4(aAt, 1.0); vec3 up = normalize((viewMatrix*vec4(-0.22, 1.0, 0.0, 0.0)).xyz), rt = normalize(cross(up, vec3(0.0, 0.0, 1.0)));\n float s = aS.y*k; if (aS.w > 0.5){ float q = uT*2.0 + aS.x*9.0; p.xyz += up*s*(t*5.0) + rt*s*sin(q)*1.2; s *= 0.09*(1.0 - t); p.xyz += (rt*position.x + up*(position.y - 0.5))*s; } else { float b = 0.82 + 0.3*sin(uT*7.0*aS.z + aS.x*3.0); p.xyz += rt*position.x*s*0.85 + up*(position.y*b - 0.16)*s; p.z += 0.02*k; } gl_Position = projectionMatrix*p; }',
      fragmentShader: 'uniform float uT; varying vec2 vUv; varying vec3 vS;\nfloat h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }\nvoid main(){ float a; if (vS.z > 0.5){ a = smoothstep(0.5, 0.1, length(vUv - 0.5)); gl_FragColor = vec4(vec3(1.0, 0.5, 0.12)*a, a); }\n else { float y = vUv.y, t = uT*1.7, n = ns(vec2(vUv.x*3.0 + vS.x*7.0, y*2.4 - t)), m = ns(vec2(vUv.x*7.0 - vS.x*5.0, y*5.0 - t*1.9)); float x = (vUv.x - 0.5)*2.0 + (n - 0.5)*1.3*y; float w = 0.52*pow(max(0.0, 1.0 - y), 0.75)*smoothstep(-0.02, 0.22, y) + 0.02; a = smoothstep(1.0, 0.15, abs(x)/w)*smoothstep(0.0, 0.18, y)*(1.0 - 0.75*y); a = clamp(a*1.35 - (m*0.55 + n*0.35)*(0.25 + y), 0.0, 1.0); vec3 c = mix(vec3(0.75, 0.07, 0.008), vec3(1.0, 0.33, 0.035), smoothstep(0.05, 0.4, a)); c = mix(c, vec3(1.0, 0.72, 0.25), smoothstep(0.45, 0.95, a)); a = smoothstep(0.0, 0.35, a)*0.42; gl_FragColor = vec4(c*a, a); }\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    m.name = 'afkMount:fire'; m.frustumCulled = false; m.renderOrder = 3; m.material.blending = T.CustomBlending; m.material.blendSrc = T.OneFactor; m.material.blendDst = T.OneFactor; M.put(m);
    const v = new T.Vector3(); return () => { for (let i = 0; i < n; i++) { M.main.getVertexPosition(at[i][0], v); v.applyMatrix4(M.main.matrix); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; } pa.needsUpdate = true; };
  }

  // a model's own shape changed (its numbers copied first): `smooth` { of(x, y, z, bone) -> 0..1, n } draws spikes and horns in, `shape(x, y, z, bone) -> [x, y, z]` moves points
  function* remould(T, g, B, first) {
    const P = g.attributes.position, n = P.count, X = new Float32Array(n * 3), id = new Uint32Array(n), seen = new Map(), I = g.index, nf = (I ? I.count : n) / 3, at = (k) => I ? I.getX(k) : k, dom = new Uint8Array(n), J = first && first.attributes.skinIndex, W = first && first.attributes.skinWeight;
    for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.round(x * 5e3) + ',' + Math.round(y * 5e3) + ',' + Math.round(z * 5e3); X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = z; let q = seen.get(k); if (q === undefined) seen.set(k, q = seen.size); id[i] = q; if (J) { let b = 0, w = -1; for (let e = 0; e < 4; e++) { const v = W.getComponent(i, e); if (v > w) { w = v; b = J.getComponent(i, e); } } dom[i] = b; } if (i % 2500 === 2499) yield; }
    const m = seen.size, V = new Float32Array(m * 3), w = new Float32Array(m), hit = new Uint8Array(m); for (let i = 0; i < n; i++) { const q = id[i]; for (let j = 0; j < 3; j++) V[q * 3 + j] = X[i * 3 + j]; if (B.smooth) w[q] = B.smooth.of(X[i * 3], X[i * 3 + 1], X[i * 3 + 2], dom[i]); if (w[q] > 0.01) hit[q] = 1; if (i % 6000 === 5999) yield; }
    if (B.smooth) { const A = []; for (let f = 0; f < nf; f++) { const a = id[at(f * 3)], b = id[at(f * 3 + 1)], c = id[at(f * 3 + 2)]; for (const [p, q] of [[a, b], [b, c], [c, a]]) { if (w[p] > 0.01) A.push(p, q); if (w[q] > 0.01) A.push(q, p); } if (f % 6000 === 5999) yield; }
      const S = new Float32Array(m * 3), N = new Uint16Array(m); for (let k = 0; k < B.smooth.n; k++) { S.fill(0); N.fill(0); for (let e = 0; e < A.length; e += 2) { const p = A[e] * 3, q = A[e + 1] * 3; S[p] += V[q]; S[p + 1] += V[q + 1]; S[p + 2] += V[q + 2]; N[A[e]]++; } for (let i = 0; i < m; i++) if (N[i]) for (let j = 0; j < 3; j++) V[i * 3 + j] = mix(V[i * 3 + j], S[i * 3 + j] / N[i], w[i] * 0.9); yield; } }
    // (`seam`: a crack in the model, open edges on either side of it, drawn together)
    if (B.seam) { const E = new Map(), rim = new Map(), key = (a, c) => a < c ? a * 1e6 + c : c * 1e6 + a; for (let f = 0; f < nf; f++) { const a = id[at(f * 3)], c = id[at(f * 3 + 1)], d = id[at(f * 3 + 2)]; for (const e of [key(a, c), key(c, d), key(d, a)]) E.set(e, (E.get(e) || 0) + 1); if (f % 1500 === 1499) yield; } let k = 0; for (const [e, c] of E) { if (c === 1) for (const v of [Math.floor(e / 1e6), e % 1e6]) if (B.seam.of(V[v * 3], V[v * 3 + 1], V[v * 3 + 2])) rim.set(v, null); if (++k % 9000 === 0) yield; } yield;
      const nb = new Map(); for (const [e, c] of E) if (c === 1) { const a = Math.floor(e / 1e6), d = e % 1e6; (nb.get(a) || nb.set(a, new Set()).get(a)).add(d); (nb.get(d) || nb.set(d, new Set()).get(d)).add(a); } yield; const L = [...rim.keys()], near = (a) => { const N = new Set([a]); let W = [a]; for (let j = 0; j < 4; j++) { const Q = []; W.forEach((v) => (nb.get(v) || []).forEach((u) => { if (!N.has(u)) { N.add(u); Q.push(u); } })); W = Q; } return N; };
      for (let i = 0; i < L.length; i++) { const a = L[i], N = near(a); let best = B.seam.gap * B.seam.gap, t = -1; for (const c of L) { if (N.has(c)) continue; const d = (V[a * 3] - V[c * 3]) ** 2 + (V[a * 3 + 1] - V[c * 3 + 1]) ** 2 + (V[a * 3 + 2] - V[c * 3 + 2]) ** 2; if (d < best) { best = d; t = c; } } if (t >= 0) rim.set(a, [0, 1, 2].map((j) => (V[a * 3 + j] * 0.45 + V[t * 3 + j] * 0.55))); if (i % 40 === 39) yield; } rim.forEach((v, a) => { if (v) { V[a * 3] = v[0]; V[a * 3 + 1] = v[1]; V[a * 3 + 2] = v[2]; hit[a] = 1; } }); }
    if (B.shape) for (let i = 0, done = new Uint8Array(m); i < n; i++) { const q = id[i]; if (!done[q]) { done[q] = 1; const v = B.shape(V[q * 3], V[q * 3 + 1], V[q * 3 + 2], dom[i]); if (v) { V[q * 3] = v[0]; V[q * 3 + 1] = v[1]; V[q * 3 + 2] = v[2]; hit[q] = 1; } } if (i % 6000 === 5999) yield; }
    const F = new Float32Array(m * 3); for (let f = 0; f < nf; f++) { const a = id[at(f * 3)] * 3, b = id[at(f * 3 + 1)] * 3, c = id[at(f * 3 + 2)] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { F[q] += x; F[q + 1] += y; F[q + 2] += z; } if (f % 6000 === 5999) yield; }
    const O = g.attributes.normal, K = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = id[i] * 3, l = Math.hypot(F[q], F[q + 1], F[q + 2]); X[i * 3] = V[q]; X[i * 3 + 1] = V[q + 1]; X[i * 3 + 2] = V[q + 2]; if (hit[id[i]] && l > 0) { K[i * 3] = F[q] / l; K[i * 3 + 1] = F[q + 1] / l; K[i * 3 + 2] = F[q + 2] / l; } else { K[i * 3] = O.getX(i); K[i * 3 + 1] = O.getY(i); K[i * 3 + 2] = O.getZ(i); } if (i % 6000 === 5999) yield; }
    g.setAttribute('position', new T.BufferAttribute(X, 3)); g.setAttribute('normal', new T.BufferAttribute(K, 3)); yield;
  }

  // what an elk wears: cloth, girth, breast strap, headstall, bosses, a runner wound through the antlers, the saddle. o: the stuffs by name (vine, leaves may be left out); thorns, every, loose: how many
  function* elkTack(M, o) {
    const T = M.T, S = M.skin, TR = [0, 1, 4, 8, 12, 16], P = S.P, cast = yield* S.part(TR), n = 40, mids = []; yield* ahead(o.cloth); yield* ahead(o.leather); if (o.leaves) yield* ahead(o.leaves);
    for (let i = 0; i <= n; i++) { const z = mix(-0.3, 0.3, i / n), a = cast([0, 0.55, z], [1, 0, 0]), b = cast([0, 0.55, z], [-1, 0, 0]); mids.push(a && b ? (a.r - b.r) / 2 : null); if (i % 5 === 4) yield; } for (let i = 0; i <= n; i++) if (mids[i] === null) mids[i] = mids[i - 1] || mids.find((v) => v !== null) || 0;
    const mid = (z) => { const t = Math.max(0, Math.min(n - 0.001, (z + 0.3) / 0.6 * n)), i = Math.floor(t); return mix(mids[i], mids[i + 1], t - i); }; yield;
    const felt = Piece(); yield* cloth(felt, cast, { z: [-0.175, 0.12], y: 0.53, mid, round: (t) => 1.98 - 0.14 * Math.pow(Math.abs(t * 2 - 1), 4), out: 0.0055 }); M.wear(finish(T, S, felt, stuff(o.cloth), 'cloth')); yield;
    const L = Piece(), y = 0.53;
    yield* strap(L, cast, (t, l) => { const a = t * 6.2832, z = 0.052 + l * 0.0105; return [[mid(z), y, z], [Math.sin(a), Math.cos(a), 0]]; }, { n: 72, out: 0.0065, rep: 10 }); yield;   // (the girth)
    yield* strap(L, cast, (t, l) => { const a = (t * 2 - 1) * 1.9, z = 0.09, yy = 0.485 + 0.06 * Math.pow(Math.abs(t * 2 - 1), 1.6) + l * 0.0095; return [[mid(z), yy, z], [Math.sin(a), 0, Math.cos(a)]]; }, { n: 56, out: 0.006, rep: 8, flip: true, taut: 200 }); yield;   // (the breast strap)
    // the headstall: a noseband square to the nose, a strap from it up each cheek and behind the ears
    const H = yield* S.part([3]), ax = [0, -0.4, 0.917], up = [0, 0.917, 0.4], hx = (() => { const a = H([0, 0.7, 0.44], [1, 0, 0]), b = H([0, 0.7, 0.44], [-1, 0, 0]); return a && b ? (a.r - b.r) / 2 : -0.02; })();
    yield* strap(L, H, (t, l) => { const a = t * 6.2832, c = [hx, 0.686 + ax[1] * l * 0.007, 0.462 + ax[2] * l * 0.007]; return [c, [Math.sin(a), up[1] * Math.cos(a), up[2] * Math.cos(a)]]; }, { n: 44, out: 0.0015, th: 0.0025, rep: 5, most: 0.047 }); yield;
    for (const s of [-1, 1]) yield* strap(L, H, (t, l) => [[hx, 0.694 + 0.036 * t + 0.0055 * l * 0.95, 0.462 - 0.1 * t + 0.0055 * l * 0.3], [s, 0, 0]], { n: 20, out: 0.0015, th: 0.0025, rep: 3, flip: s > 0 });
    M.wear(finish(T, S, L, stuff(o.leather), 'straps')); yield;
    // brass: a boss on the breast, studs along the breast strap, rings at the noseband
    const B = Piece(), disc = (h, r, dd) => { const b0 = B.on.length, N = new T.Vector3(...h.d), X = new T.Vector3(0, 1, 0).cross(N).normalize(), Y = N.clone().cross(X), C = new T.Vector3(...h.o).addScaledVector(N, h.r + dd); for (let i = 0; i <= 5; i++) for (let j = 0; j <= 14; j++) { const e = i / 5 * 1.5, f = j / 14 * 6.2832, q = C.clone().addScaledVector(X, r * Math.sin(e) * Math.cos(f)).addScaledVector(Y, r * Math.sin(e) * Math.sin(f)).addScaledVector(N, r * 0.42 * Math.cos(e)); B.p.push(q.x, q.y, q.z); B.uv.push(0, 0); B.on.push(h.i); if (i && j) { const a = b0 + i * 15 + j; B.ix.push(a - 16, a - 1, a - 15, a - 15, a - 1, a); } } };
    const ray = (c, o2, d, r, dd) => { const h = c(o2, d); if (h) disc({ o: o2, d, r: h.r, i: h.i }, r, dd); };
    for (let i = -4; i <= 4; i++) { const t = i / 4 * 0.62, a = t * 1.9; ray(cast, [mid(0.09), 0.485 + 0.06 * Math.pow(Math.abs(t), 1.6), 0.09], [Math.sin(a), 0, Math.cos(a)], i ? 0.0058 : 0.015, i ? 0.0085 : 0.009); }
    for (const s of [-1, 1]) ray(H, [hx, 0.692, 0.462], [s, 0, 0], 0.0062, 0.003); M.wear(finish(T, S, B, stuff(o.brass), 'brass')); yield;
    // bramble through the antlers: a runner wound round each beam, leaves on it and on the tines
    if (o.vine) { const V = Piece(), Lf = Piece(), R = rng(23), ant = []; for (let i = 0; i < P.count; i++) if (S.dom[i] === 3 && P.getY(i) > 0.815) ant.push(i); yield;
    for (const s of [-1, 1]) {
      const side = ant.filter((i) => (P.getX(i) - hx) * s > 0.004), pts = []; yield; for (let k = 0; k <= 60; k++) { if (k % 6 === 5) yield; const z = mix(0.335, 0.16, k / 60), near = side.filter((i) => Math.abs(P.getZ(i) - z) < 0.012); if (near.length < 3) continue; let lo = 9; near.forEach((i) => { lo = Math.min(lo, P.getY(i)); }); const beam = near.filter((i) => P.getY(i) < lo + 0.022); let x = 0, yy = 0; beam.forEach((i) => { x += P.getX(i); yy += P.getY(i); }); x /= beam.length; yy /= beam.length; const a = k * 0.55 * s, r = 0.0135; pts.push(new T.Vector3(x + r * Math.cos(a), yy + r * Math.sin(a), z)); }
      yield; if (pts.length > 6) { const cv = new T.CatmullRomCurve3(pts), tg = new T.TubeGeometry(cv, 110, 0.0026, 6), b0 = V.on.length, tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) { V.p.push(tp.getX(i), tp.getY(i), tp.getZ(i)); V.uv.push(0, 0); V.on.push([[3, 1]]); } for (let i = 0; i < tg.index.count; i++) V.ix.push(b0 + tg.index.getX(i)); tg.dispose(); if (o.thorns) for (let k = 0; k < o.thorns; k++) { const q = cv.getPointAt((k + 0.5) / o.thorns), d = new T.Vector3(R() - 0.5, R() * 0.8 - 0.2, R() - 0.5).normalize(); spike(V, T, q, d, 0.011 + R() * 0.007, 0.0022, [[3, 1]]); if (k % 12 === 11) yield; } } yield;
      const leaf = (c, size) => { const N = new T.Vector3(R() - 0.5 + s * 0.4, R() * 0.7 - 0.15, R() - 0.5).normalize(), A = new T.Vector3(R() - 0.5, R() - 0.75, R() - 0.5).cross(N).normalize(), Bb = N.clone().cross(A), b0 = Lf.on.length, q = R() < 0.72 ? 0 : 0.5; for (const e of [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [-0.5, 0.55, 0, 0.55], [0.5, 0.55, 1, 0.55], [-0.5, 1, 0, 1], [0.5, 1, 1, 1]]) { const v = c.clone().addScaledVector(A, e[0] * size).addScaledVector(Bb, e[1] * size).addScaledVector(N, e[1] === 0.55 ? size * 0.12 : 0); Lf.p.push(v.x, v.y, v.z); Lf.uv.push(q + e[2] * 0.5, e[3]); Lf.on.push([[3, 1]]); } Lf.ix.push(b0, b0 + 1, b0 + 2, b0 + 2, b0 + 1, b0 + 3, b0 + 2, b0 + 3, b0 + 4, b0 + 4, b0 + 3, b0 + 5); };
      pts.forEach((q, i) => { if (i % (o.every || 2) === 0) leaf(q, 0.026 + R() * 0.014); }); for (let k = 0; k < (o.loose === undefined ? 16 : o.loose) && side.length; k++) { const i = side[(R() * side.length) | 0]; if (P.getY(i) < 0.93) leaf(new T.Vector3(P.getX(i), P.getY(i), P.getZ(i)), 0.022 + R() * 0.012); } yield;
    }
    if (V.on.length) M.wear(finish(T, S, V, stuff(o.vine), 'vine')); if (Lf.on.length) M.wear(finish(T, S, Lf, stuff(o.leaves), 'leaves')); yield; }
    const t0 = cast([mid(-0.02), y, -0.02], [0, 1, 0]); yield* saddle(M, { mat: o.saddle, k: 0.41, z: -0.015, top: y + (t0 ? t0.r : 0.1) + 0.006, up: -0.03, out: 0.0085, cast, mid, bones: [[0, 0.55], [1, 0.45]] });
  }

  // a kit's tail that its idle clip lets sink into the ground: these bones' joints turned up by `a` over the clip's own pose (which writes them each frame, or not)
  function tailUp(K, l, a) { l.forEach((i) => { const b = K.main.skeleton.bones[i].parent, u = b.userData; if (u.up !== b.rotation.x) u.own = b.rotation.x; b.rotation.x = u.up = u.own + a; }); }
  const MOUNTS = {
    // a red stag of the bramble woods: DC3D's great elk in a russet coat, bramble grown through its antlers; a wood-ranger's saddle on a green felt cloth
    bramblewood_mount: {
      dc: ['beast', 'giant elk'], tall: 2.36, low: 0.62, soft: (x, y, z) => Math.max(sm(0.0, 0.2, (z - 0.27) * 0.8 + (y - 0.5) * 0.6), sm(0.7, 0.77, y)),
      coat: { of: (x, y, z, b) => [(b === 2 || b === 3) && y > 0.79 ? 1 - sm(0.8, 0.822, y) : 1, y],
        // (the cream hide to russet, legs and mane to dark brown, a little paler under the belly; the antlers keep their own colour, a shade darker)
        glsl: 'float k = pow(clamp(l, 0.0, 1.0), 0.85); vec3 r = vec3(0.47, 0.175, 0.068) * k * (0.72 + 0.4 * k); float leg = 1.0 - smoothstep(0.16, 0.42, vCoat.y); r = mix(r, vec3(0.13, 0.058, 0.03) * (0.35 + 0.65 * k), leg * 0.9); c = mix(c * vec3(0.62, 0.52, 0.44), r, vCoat.x);' },
      tack: (M) => elkTack(M, { cloth: 'bramble', leather: 'leather', brass: 'brass', vine: 'vine', leaves: 'leaves' })
    },
    // the Compact's grey warhorse in its dark cloth, four lanterns alight at the saddle: the war camp's own still model (rl_destrier), given bones here
    war_hearth: {
      still: 'rl_destrier', tall: 2.02, low: 0.42, shade: { id: 'lamps', color: 'float lan = smoothstep(0.4, 0.9, vGlow.x), lampK = lan * smoothstep(0.32, 0.5, l); own = vec3(1.0, 0.5, 0.16) * uGlow * lampK; c = mix(c, c * vec3(0.3, 0.27, 0.25), lan * (1.0 - lampK)); float wv = smoothstep(1.0, 1.35, c.b / max(c.r, 0.0015)) * vGlow.y * (1.0 - lan); c = mix(c, vec3(0.016, 0.034, 0.072) * clamp(l / 0.017, 0.55, 1.0), max(wv * (1.0 - smoothstep(0.05, 0.12, l)), smoothstep(0.35, 0.8, vGlow.z) * smoothstep(0.015, 0.03, l)));' },
      // the bones: [name, parent, x, y, z] (metres, the model's own)
      bones: [['ground', -1, 0, 0, 0], ['trunk', 0, 0, 0.9, 0.1], ['belly', 1, 0, 1.15, 0.3], ['neck', 1, 0, 1.42, 0.82], ['neck2', 3, 0, 1.68, 1.12], ['head', 4, 0, 1.9, 1.38], ['earL', 5, 0.12, 2.0, 1.5], ['earR', 5, -0.12, 2.0, 1.5],
        ['tail', 1, 0, 1.52, -0.6], ['tail2', 8, 0, 1.15, -0.76], ['tail3', 9, 0, 0.75, -0.78], ['lamp0', 1, 0.4, 1.36, 0.16], ['lamp1', 1, 0.4, 1.36, 0.57], ['lamp2', 1, -0.4, 1.36, 0.16], ['lamp3', 1, -0.4, 1.36, 0.57]],
      weigh(x, y, z) {
        const ax = Math.abs(x), W = [], add = (b, w) => { if (w > 0.004) W.push([b, w]); };
        if (ax > 0.352 && y < 1.3 && y > 0.88 && (z > 0.05 && z < 0.27 || z > 0.46 && z < 0.67)) return [[11 + (z > 0.4 ? 1 : 0) + (x < 0 ? 2 : 0), 1]];
        if (z < -0.6 && !(y > 1.15 && ax > 0.2)) { const t = sm(1.62, 1.4, y) * sm(-0.58, -0.68, z), b = sm(1.35, 0.95, y), c = sm(0.95, 0.5, y); add(1, 1 - t); add(8, t * (1 - b)); add(9, t * b * (1 - c)); add(10, t * b * c); if (t > 0.02) return W; W.length = 0; }
        const s = ((y - 1.45) * 0.47 + (z - 0.85) * 0.53) / 0.5018, q = z - (1.26 + (y - 1.62) * 0.22), hi = sm(1.12, 1.3, y) * sm(0.6, 0.8, z), hd = sm(-0.05, 0.06, q) * hi, n = sm(0.02, 0.4, s) * hi, n2 = sm(0.42, 0.85, s) * hi;
        if (y > 1.98 && z > 1.42 && ax > 0.045) { const e = sm(1.98, 2.06, y); add(5, 1 - e); add(x > 0 ? 6 : 7, e); return W; }
        const up = sm(0.1, 0.95, y), be = 0.8 * sm(0.8, 1.0, y) * sm(1.6, 1.3, y) * sm(-0.35, 0.0, z) * sm(0.75, 0.5, z);
        const rest = (1 - hd) * (1 - n); add(5, hd); add(4, (1 - hd) * n * n2); add(3, (1 - hd) * n * (1 - n2)); add(0, rest * (1 - up)); add(2, rest * up * be); add(1, rest * up * (1 - be)); W.sort((a, b) => b[1] - a[1]); return W.slice(0, 4);
      },
      // (of the shader's change: a lantern - its panes burn, its frame is dark iron -, the cloth - bluer -, and the places of the cloth where the model's picture has pale streaks)
      glow: (x, y, z) => [Math.abs(x) > 0.352 && y > 0.9 && y < 1.31 && (z > 0.05 && z < 0.27 || z > 0.46 && z < 0.67) ? 1 : 0, y > 1.17 && z > -0.66 && z < 1.12 - (y - 1.3) * 0.98 ? 1 : 0, z > 0.62 && z < 0.98 - (y - 1.3) * 0.76 && y > 1.27 && y < 1.68 || z < 0.0 && z > -0.62 && y > 1.45 ? 1 : 0]
    }
  };

  // ------------------------------------------------------------------ ten more, from models we have (2026-12-24)
  const HORSE = MOUNTS.war_hearth, STAG = MOUNTS.bramblewood_mount, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  // the destrier without its lanterns: their points drawn in under the saddle
  const lampless = (x, y, z) => Math.abs(x) > 0.345 && y < 1.345 && y > 0.88 && (z > 0.05 && z < 0.27 || z > 0.46 && z < 0.67) ? [Math.sign(x) * 0.12, 1.25, z] : null;
  // where on the horse: its cloth (0..1), its mane and tail (0..1), its height
  const inside = (L, a, b) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > b) !== (L[j][1] > b) && a < (L[j][0] - L[i][0]) * (b - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; };
  const MANE = [[1.6, 2.1], [1.3, 2.1], [0.85, 1.96], [0.6, 1.84], [0.66, 1.6], [0.9, 1.54], [1.12, 1.6], [1.28, 1.76], [1.36, 1.95], [1.44, 1.93], [1.6, 1.9]];
  const horseAt = (x, y, z) => [y > 1.17 && z > -0.66 && z < 1.12 - (y - 1.3) * 0.98 && !inside(MANE, z, y) ? 1 : 0, inside(MANE, z, y) && !(y > 1.97 && z > 1.4 && Math.abs(x) > 0.04) || z < -0.61 && !(y > 1.15 && Math.abs(x) > 0.2) ? 1 : 0, y];
  // a strider's bones (rl_strider): the legs stay with the ground, neck in two, tail in three
  const STRIDE = [['ground', -1, 0, 0, 0], ['trunk', 0, 0, 1.0, -0.1], ['belly', 1, 0, 1.05, 0], ['neck', 1, 0, 1.5, 0.5], ['neck2', 3, 0, 1.78, 0.72], ['head', 4, 0, 2.0, 0.9], ['tail', 1, 0, 1.25, -0.68], ['tail2', 6, 0, 0.92, -1.05], ['tail3', 7, 0, 0.7, -1.42]];
  function strideW(x, y, z) {
    const W = [], add = (b, w) => { if (w > 0.004) W.push([b, w]); }, tl = z < -0.45 && y > 0.45 && (y > 0.98 - (z + 0.62) * 0.62 - 0.32 || z < -1.0) ? sm(-0.5, -0.95, z) : 0;
    if (tl > 0) { const b = sm(-0.85, -1.25, z), c = sm(-1.25, -1.65, z); add(1, 1 - tl); add(6, tl * (1 - b)); add(7, tl * b * (1 - c)); add(8, tl * b * c); return W; }
    const u = ((y - 1.45) * 0.78 + (z - 0.42) * 0.62), hi = sm(1.18, 1.4, y) * sm(0.32, 0.5, z), n = sm(-0.02, 0.28, u) * hi, n2 = sm(0.26, 0.56, u), hd = sm(0.5, 0.68, u + Math.max(0, z - 0.9) * 0.7) * hi;
    const up = sm(0.12, 0.95, y), be = 0.8 * sm(0.85, 1.0, y) * sm(1.4, 1.2, y) * sm(-0.35, -0.1, z) * sm(0.4, 0.2, z), rest = (1 - hd) * (1 - n); add(5, hd); add(4, (1 - hd) * n * n2); add(3, (1 - hd) * n * (1 - n2)); add(0, rest * (1 - up)); add(2, rest * up * be); add(1, rest * up * (1 - be)); W.sort((a, b) => b[1] - a[1]); return W.slice(0, 4);
  }
  // it stands as a big reptile does: slow breath, the head turned in short quick looks, the tail never quite still
  function strideLive(K) {
    const b = K.b, t = K.t, L = K.L, q = Math.sin(t * 0.37) + Math.sin(t * 0.83 + 2), to = q > 0.9 ? 0.3 : q < -0.9 ? -0.3 : 0; L.q = mix(L.q || 0, to, 1 - Math.exp(-K.dt * 5)); const sw = Math.sin(t * 0.29) * 0.01;
    b.trunk.position.set(b.trunk.userData.p0.x + sw, b.trunk.userData.p0.y - 0.006 - 0.005 * Math.cos(t * 0.58), b.trunk.userData.p0.z); b.belly.scale.set(1 + 0.018 * K.br, 1 + 0.01 * K.br, 1);
    b.neck.rotation.set(K.n * K.low * 0.55 + 0.012 * K.br, K.y * 0.35 + L.q * 0.25, 0); b.neck2.rotation.set(K.n * K.low * 0.45, K.y * 0.35 + L.q * 0.35, 0); b.head.rotation.set(-K.n * K.low * 0.35 + K.h + 0.02 * Math.sin(t * 0.9), K.y * 0.25 + L.q * 0.7, L.q * 0.25);
    b.tail.rotation.set(0.02 * K.br, 0.10 * Math.sin(t * 0.47), 0); b.tail2.rotation.set(0.03 * Math.sin(t * 0.6), 0.16 * Math.sin(t * 0.47 - 0.8), 0); b.tail3.rotation.set(0.05 * Math.sin(t * 0.6 - 0.8), 0.24 * Math.sin(t * 0.47 - 1.7), 0);
  }
  const STRIDER = { still: 'rl_strider', low: 0.7, bones: STRIDE, weigh: strideW, live: strideLive };
  // what a creature with a level back wears. o: trunk, neck: the bones; y: the height of the rays' middle line; cloth, saddle, hoops
  function* bodyTack(M, o) {
    const T = M.T, S = M.skin, L = Piece(), B = Piece(), cast = yield* S.part(o.trunk), mid = yield* middle(cast, o.y, o.z[0], o.z[1]); for (const k of [o.cloth && o.cloth.stuff, o.leather]) if (k) yield* ahead(k);
    if (o.cloth) { const q = Piece(); yield* cloth(q, cast, Object.assign({ y: o.y, mid, out: 0.0055 }, o.cloth)); M.wear(finish(T, S, q, stuff(o.cloth.stuff), 'cloth')); yield; }
    yield* hoops(M, L, B, o.hoops); M.wear(finish(T, S, L, stuff(o.leather), 'straps')); yield; if (B.on.length) M.wear(finish(T, S, B, stuff(o.metal), 'studs')); yield;
    if (o.saddle) { const c = o.saddle.only ? yield* S.part(o.saddle.only) : cast, h = c([mid(o.saddle.z), o.y, o.saddle.z], [0, 1, 0]); yield* saddle(M, Object.assign({ top: o.y + (h ? h.r : 0.1) + 0.006, up: -0.03, out: 0.0085, cast: c, mid }, o.saddle)); }
  }
  const row = (n, a) => Array.from({ length: n }, (_, i) => (i / (n - 1) * 2 - 1) * a);
  Object.assign(MOUNTS, {
    // the white elk of the steppe: DC3D's great elk under snow-white hair, rime on its antlers; a northern saddle on slate-blue wool
    rimefang_mount: Object.assign({}, STAG, { tall: 2.42, coat: { of: STAG.coat.of,
      glsl: 'float k = pow(clamp(l, 0.0, 1.0), 0.55); vec3 w = mix(vec3(0.24, 0.28, 0.35), vec3(0.62, 0.65, 0.69), smoothstep(0.15, 0.95, k)); w = mix(w, vec3(0.045, 0.045, 0.052) * (0.4 + 0.9 * k), (1.0 - smoothstep(0.03, 0.075, vCoat.y)) * 0.92); w = mix(w, vec3(0.05, 0.05, 0.06), smoothstep(0.485, 0.505, vAt.z) * step(0.6, vAt.y) * 0.8); float fr = smoothstep(0.86, 1.0, vCoat.y); vec3 a = mix(vec3(0.115, 0.105, 0.10) * (0.35 + 1.3 * k), vec3(0.60, 0.68, 0.78), 0.10 + 0.72 * fr); c = mix(a, w, vCoat.x);' },
      tack: (M) => elkTack(M, { cloth: 'frost', leather: 'leather', brass: 'silver', saddle: 0xc8c0c0 }) }),
    // the black stag of the deep thorns: runners full of thorns through its antlers, a few leaves gone red; black tack, iron
    thornwild_mount: Object.assign({}, STAG, { tall: 2.42, coat: { of: STAG.coat.of,
      glsl: 'float k = pow(clamp(l, 0.0, 1.0), 0.8); vec3 w = vec3(0.020, 0.017, 0.017) * (0.30 + 1.2 * k); w = mix(w, vec3(0.060, 0.036, 0.020), smoothstep(0.5, 0.9, k) * smoothstep(0.35, 0.5, vCoat.y) * 0.5); c = mix(vec3(0.085, 0.060, 0.042) * (0.25 + 1.3 * k), w, vCoat.x);' },
      tack: (M) => elkTack(M, { cloth: 'thorn', leather: 'black', brass: 'iron', vine: 'thornvine', leaves: 'redleaves', thorns: 70, every: 6, loose: 5, saddle: 0x6a5f5c }) }),
    // the pale hound of the barrows, as tall at the shoulder as a pony: DC3D's jackal gone grey as ash, its eyes white light; a grave cloth, worn straps
    barrows_mount: {
      dc: ['desert', 'jackal'], tall: 1.66, low: 0.75, soft: (x, y, z) => Math.max(sm(0.0, 0.16, (z - 0.27) * 0.8 + (y - 0.6) * 0.6), sm(0.8, 0.88, y)),
      coat: { k: 0.5, of: (x, y, z) => [1, y], glsl: 'float k = pow(clamp(l, 0.0, 1.0), 0.45); vec3 w = mix(vec3(0.10, 0.105, 0.12), vec3(0.37, 0.385, 0.41), smoothstep(0.25, 0.95, k)); w *= 0.75 + 0.25 * smoothstep(0.0, 0.3, vAt.y); w = mix(w, vec3(0.30, 0.22, 0.23), smoothstep(0.86, 0.95, vAt.y) * 0.35); w = mix(w, vec3(0.06, 0.06, 0.07), smoothstep(0.538, 0.548, vAt.z)); float e = min(distance(vAt * vec3(1.0, 1.5, 0.6), vec3(-0.045, 0.790 * 1.5, 0.272)), distance(vAt * vec3(1.0, 1.5, 0.6), vec3(0.042, 0.785 * 1.5, 0.272))); own = vec3(0.86, 0.95, 1.0) * 1.7 * smoothstep(0.017, 0.010, e) * (0.88 + 0.12 * sin(uT * 1.3)); w *= 1.0 - 0.75 * smoothstep(0.034, 0.018, e); c = w;' },
      tack: (M) => bodyTack(M, { trunk: [0, 1, 4, 8, 12, 16], y: 0.57, z: [-0.28, 0.26], leather: 'black', metal: 'iron', cloth: { stuff: 'shroud', z: [-0.19, 0.13], round: (t) => 1.72 - 0.16 * Math.pow(Math.abs(t * 2 - 1), 4) },
        hoops: [{ c: [0, 0.57, 0.075], a: X, b: Y, n: Z, w: 0.012, out: 0.0065, on: [0, 1, 4, 8], n: Z }, { c: [0, 0.5, 0.1], a: X, b: Z, n: Y, w: 0.0115, bow: 0.06, from: -1.8, to: 1.8, out: 0.006, taut: 200, on: [0, 1, 4, 8], studs: [row(9, 1.2), 0.006] },
          { c: [0, 0.68, 0.335], a: X, b: [0, 0.68, -0.73], n: [0, 0.73, 0.68], w: 0.018, out: 0.004, th: 0.005, on: [1, 2, 3], studs: [row(15, 2.9), 0.0065] }], saddle: { k: 0.44, z: -0.03, bones: [[0, 0.55], [1, 0.45]], mat: 0xa09a98 } }) },
    // the great turtle of the salt marshes: DC3D's dragon turtle without its horns, the spikes of its shell worn smooth by the tide; a saddle high on the shell, held by ropes of harness
    saltmarrow_mount: {
      eyes: 0x2a1c0a, dc: ['sea', 'dragon turtle'], tall: 1.42, low: 0.35, necks: [2, 3, 26, 27, 28, 29],
      smooth: { n: 60, of: (x, y, z, b) => b === 3 || b > 25 ? sm(0.895, 0.915, y) * sm(0.8, 0.74, z) : b > 19 ? 0.7 * sm(0.02, 0.0, 0) * 0 : y > 0.5 && z < 0.34 && z > -0.62 ? 0.9 * sm(0.5, 0.56, y) : z < 0.62 && y > 0.6 ? 0.5 * sm(0.5, 0.46, z) : 0 },
      coat: { of: (x, y, z, b) => [b < 2 && y > 0.4 ? 1 : 0, y], pars: 'vec3 vh(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))))*43758.5453); } vec2 plates(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, n = 0.0; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++){ vec3 g = vec3(float(x), float(y), float(z)), o = vh(vec3(abs(i.x + g.x + 0.5), i.y + g.y, i.z + g.z)); if (i.x + g.x < 0.0) o.x = 1.0 - o.x; float d = length(g + 0.2 + 0.6*o - f); if (d < a){ b = a; a = d; n = o.y; } else if (d < b) b = d; } return vec2(b - a, n); }',
        // (the shell: horn plates with dark seams between them, rubbed paler toward their middles)
        glsl: 'float d = pow(clamp(l, 0.0, 1.0), 0.65); vec3 skin = mix(vec3(0.030, 0.050, 0.052), vec3(0.105, 0.150, 0.135), smoothstep(0.08, 0.32, d)); skin = mix(skin, vec3(0.42, 0.38, 0.27), smoothstep(0.32, 0.62, d)); float sh = vCoat.x * smoothstep(0.42, 0.5, vAt.y); vec3 shell = mix(vec3(0.030, 0.032, 0.026), vec3(0.150, 0.118, 0.070), smoothstep(0.08, 0.36, d)); vec2 pl = plates(vec3((vAt.x - 0.03) * 4.4, vAt.y * 3.4, vAt.z * 4.4)); shell *= mix(0.75, 1.35, pl.y) * mix(0.75, 1.25, smoothstep(0.05, 0.5, pl.x)); shell = mix(vec3(0.010, 0.012, 0.010), shell, smoothstep(0.015, 0.075, pl.x)); c = mix(skin, shell, sh);' },
      tack: (M) => bodyTack(M, { trunk: [0, 1, 4, 8, 12, 16], y: 0.55, z: [-0.42, 0.3], leather: 'tan', metal: 'brass', cloth: { stuff: 'sail', z: [-0.2, 0.17], round: () => 0.62 },
        hoops: [{ c: [0, 0.55, 0.02], a: X, b: Y, n: Z, w: 0.014, out: 0.007, rep: 14, on: [0, 1, 4, 8, 12, 16] }, { c: [0, 0.55, -0.1], a: X, b: Y, n: Z, w: 0.014, out: 0.007, rep: 14, on: [0, 1, 4, 8, 12, 16] }], saddle: { k: 0.55, z: -0.03, bones: [[0, 0.55], [1, 0.45]], mat: 0xe0c0a8 } }) },
    // the green wyvern of the ridges
    wyrmspine_mount: {
      eyes: 0x8a5a08, dc: ['dungeon', 'wyvern'], tall: 2.45, low: 0.3, off: [-0.05, -0.3], live: (K) => tailUp(K, [23, 24, 25], 0.06), seam: { gap: 0.03, of: (x, y, z) => y > 0.22 && y < 0.56 && z < 0.06 && z > -0.22 },
      coat: { of: (x, y, z, b) => [b > 27 && b < 34 ? 1 : 0, y], glsl: 'float k = pow(clamp(l, 0.0, 1.0), 0.75); float wm = clamp((c.r - c.g) * 5.0 + 0.1, 0.0, 1.0), pale = smoothstep(0.35, 0.6, k); vec3 g = mix(vec3(0.022, 0.13, 0.066), vec3(0.10, 0.34, 0.17), smoothstep(0.1, 0.55, k)) * (0.45 + 0.9 * k); vec3 b = mix(g, vec3(0.50, 0.50, 0.30) * (0.4 + 0.8 * k), pale * (1.0 - vCoat.x) * 0.8); vec3 w = mix(vec3(0.030, 0.15, 0.085), vec3(0.16, 0.36, 0.20), k) * (0.5 + 0.9 * k); c = mix(b, w, vCoat.x * (0.35 + 0.65 * wm));' },
      tack: (M) => bodyTack(M, { trunk: [0, 1, 2, 12, 16], y: 0.52, z: [-0.2, 0.3], leather: 'leather', metal: 'brass',
        hoops: [{ c: [0, 0.50, 0.02], a: X, b: [0, -1, 0], n: Z, w: 0.013, out: 0.004, from: -0.95, to: 0.95, on: [0, 1, 2, 12, 16] }, { c: [0.02, 0.60, 0.33], a: X, b: [0, 0.80, -0.60], n: [0, 0.60, 0.80], w: 0.012, out: 0.004, most: 0.12, on: [2, 3, 34, 35, 36, 37], studs: [row(11, 2.6), 0.006] }], saddle: { k: 0.36, z: -0.075, bones: [[0, 0.55], [1, 0.45]] } }) },
    // the young frost dragon of the crown
    frostcrown_mount: {
      eyes: 0x1c5a8a, dc: ['tundra', 'white dragon wyrmling'], tall: 2.25, low: 0.3, off: [-0.1, -0.15], seam: { gap: 0.03, of: (x, y, z) => y > 0.3 && y < 0.56 && z < -0.12 && z > -0.36 },
      coat: { of: (x, y, z, b) => [b > 27 && b < 34 ? 1 : 0, y], glsl: 'float k = pow(clamp(l, 0.0, 1.0), 0.6); vec3 w = mix(vec3(0.075, 0.150, 0.250), vec3(0.50, 0.60, 0.68), smoothstep(0.35, 1.0, k)); vec3 m = mix(vec3(0.060, 0.085, 0.140), vec3(0.42, 0.36, 0.38), smoothstep(0.2, 0.9, k)); float warm = clamp((c.r - c.b) * 4.0, 0.0, 1.0); w = mix(w, vec3(0.17, 0.19, 0.24) * (0.3 + 0.9 * k), warm * 0.8); c = mix(w, m, vCoat.x);' },
      tack: (M) => bodyTack(M, { trunk: [0, 1, 4, 8, 12, 16], y: 0.47, z: [-0.25, 0.25], leather: 'black', metal: 'silver', hoops: [{ c: [0, 0.47, -0.09], a: X, b: [0, -1, 0], n: Z, w: 0.012, out: 0.004, most: 0.185, from: -2.1, to: 2.1, on: [0, 1, 4, 8] }, { c: [0.0, 0.66, 0.33], a: X, b: [0, 0.35, -0.94], n: [0, 0.94, 0.35], w: 0.013, out: 0.004, on: [2, 34, 35, 36, 37], studs: [row(11, 2.6), 0.006] }], saddle: { k: 0.38, z: -0.135, bones: [[0, 0.55], [1, 0.45]], mat: 0x9098a8 } }) },
    // the Covenant's strider, as it stands in the war camp, its hide a shade darker and redder, given bones here
    war_thorn: Object.assign({}, STRIDER, { tall: 2.28, shade: { id: 'thornback', color: 'float green = smoothstep(1.02, 1.5, c.g / max(c.r, 0.002)); vec3 h = c * mix(vec3(0.74, 0.56, 0.52), vec3(1.05, 0.96, 0.84), smoothstep(0.16, 0.42, l)); c = mix(h, c, green);' } }),
    // the desert's strider: the same beast without thorns or horns, longer in the neck, sand-coloured, under a red cloth
    ashdune_mount: Object.assign({}, STRIDER, { tall: 2.3,
      smooth: { n: 90, of: (x, y, z) => { const sd = z < 0.4 && z > -0.36 && y > 1.12; return sd ? 0 : y > 2.06 && z < 1.1 ? 1 : (z > 0.3 && y > 1.4 && (y - 1.4) * 0.62 + 0.36 > (z - 0.3) * 0.78 || z < -0.36 && y > 1.15 + (z + 0.36) * 0.55 - 0.05) && z < 0.98 ? (z < 0 ? 0.35 * sm(-1.7, -1.4, z) : 0.9) : 0; } }, shape: (x, y, z) => { const u = sm(1.45, 2.1, y) * sm(0.3, 0.6, z); if (y > 2.1) y = 2.1 + (y - 2.1) * 0.3; return u > 0 ? [x * (1 - 0.1 * u), y + 0.16 * u, z - 0.1 * u] : null; },
      shade: { id: 'dune', color: 'float green = smoothstep(1.02, 1.5, c.g / max(c.r, 0.002)); float k = pow(clamp(l, 0.0, 1.0), 0.6); vec3 h = mix(vec3(0.30, 0.19, 0.095), vec3(0.74, 0.60, 0.40), smoothstep(0.12, 0.62, k)); vec3 cl = vec3(0.20, 0.030, 0.018) * (0.5 + l * 12.0); float seat = smoothstep(1.50, 1.54, vAt.y) * smoothstep(0.42, 0.36, vAt.z) * smoothstep(-0.40, -0.34, vAt.z); h = mix(h, vec3(0.15, 0.062, 0.028) * (0.35 + 2.6 * k), seat); c = mix(h, cl, green * (1.0 - seat));' } }),
    // the warhorse of the old crown: black, in a black quilted caparison edged with steel, plates on breast and brow; no lanterns
    crownkeep_mount: Object.assign({}, HORSE, { tall: 2.06, shape: lampless, glow: horseAt, live: null,
      shade: { id: 'barded', color: 'float red = smoothstep(1.9, 2.8, c.r / max(c.b, 0.002)) * smoothstep(0.02, 0.05, c.r), cl = vGlow.x * (1.0 - red), pale = smoothstep(0.10, 0.22, l); vec3 coat = vec3(0.0125, 0.0120, 0.0135) * (0.25 + 2.2 * pow(l, 0.5)); float q = min(abs(fract((vAt.z + vAt.y) * 7.0) - 0.5), abs(fract((vAt.z - vAt.y) * 7.0) - 0.5)); vec3 qu = vec3(0.016, 0.0145, 0.017) * (0.55 + 0.9 * smoothstep(0.0, 0.10, q)); steel = cl * pale; vec3 st = vec3(0.26, 0.27, 0.29) * (0.6 + l * 0.6); c = mix(mix(coat, mix(qu, st, pale), cl), vec3(0.05, 0.036, 0.03) * (0.4 + l * 5.0), red);' },
      *tack(M) {
        const T = M.T, S = M.skin; yield* ahead('plate'); const tr = yield* S.part([1, 2]), hd = yield* S.part([5]), q = Piece(), A = 1.12;
        yield* plate(q, tr, { lames: 4, th: 0.012, out: 0.012, rep: 3, ray: (u, v) => { const a = u * A, y = mix(1.36, 1.0, v) + 0.12 * u * u; return [[0, y, 0.45], [Math.sin(a), 0, Math.cos(a)]]; } });
        yield* plate(q, hd, { lames: 1, th: 0.008, out: 0.012, nu: 18, nv: 20, ray: (u, v) => { const o = [0, mix(1.92, 1.66, v), mix(1.36, 1.5, v)], w = mix(1.0, 0.62, v), a = u * w, n = [0, 0.42, 0.907]; return [o, [Math.sin(a), n[1] * Math.cos(a), n[2] * Math.cos(a)]]; } });
        M.wear(finish(T, S, q, stuff('plate'), 'plates')); yield;
      } }),
    // the nightmare of the cinder throne: a black horse, mane, tail and hooves burning; its harness scorched, the hem still aglow
    cinderthrone_mount: Object.assign({}, HORSE, { tall: 2.1, shape: lampless, glow: horseAt,
      shade: { id: 'cinder', k: 0.35, pars: 'float cn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); vec4 s = vec4(0.0, 1.0, 57.0, 113.0); float n = dot(i, s.yzw); vec4 a = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0))*43758.5), b = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0) + 113.0)*43758.5); vec4 q = mix(a, b, f.z); vec2 w = mix(q.xz, q.yw, f.x); return mix(w.x, w.y, f.y); }',
        color: 'float red = smoothstep(1.9, 2.8, c.r / max(c.b, 0.002)) * smoothstep(0.02, 0.05, c.r), cl = vGlow.x * (1.0 - red), pale = smoothstep(0.10, 0.22, l), hair = vGlow.y * (1.0 - red); vec3 coat = vec3(0.0125, 0.0095, 0.0095) * (0.25 + 2.2 * pow(l, 0.5)); float n = cn(vAt * 9.0 - vec3(0.0, uT * 0.9, 0.0)), m = cn(vAt * vec3(110.0, 6.0, 80.0)); own = vec3(1.0, 0.20, 0.022) * hair * smoothstep(0.35, 0.8, m) * (0.25 + 1.3 * n) + vec3(1.0, 0.17, 0.02) * cl * pale * (0.12 + 0.75 * smoothstep(0.45, 0.8, n)) + vec3(1.0, 0.20, 0.02) * (1.0 - vGlow.x) * smoothstep(0.24, 0.03, vAt.y) * smoothstep(0.42, 0.75, cn(vAt * vec3(26.0, 13.0, 26.0) - vec3(0.0, uT * 0.7, 0.0))) * 0.9; c = mix(mix(coat, vec3(0.03, 0.022, 0.02) * (0.5 + 1.6 * n), cl), vec3(0.045, 0.024, 0.018) * (0.4 + l * 4.0), red); if (hair > 0.5) c *= 0.8; float e = min(distance(vAt, vec3(0.135, 1.835, 1.52)), distance(vAt, vec3(-0.135, 1.835, 1.52))); own += vec3(1.0, 0.30, 0.03) * smoothstep(0.027, 0.010, e) * 1.6;' },
      *tack(M) {
        const P = M.skin.P, R = rng(77), at = [], pick = (n, ok, size, spark, gap) => { let g = 0; for (let k = 0; k < 9000 && g < n; k++) { const i = (R() * P.count) | 0, x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (ok(x, y, z) && !at.some((q) => (P.getX(q[0]) - x) ** 2 + (P.getY(q[0]) - y) ** 2 + (P.getZ(q[0]) - z) ** 2 < gap * gap)) { at.push([i, size(x, y, z), k % 9 === 0 && spark]); g++; } } }; yield;
        pick(64, (x, y, z) => inside(MANE, z, y) && Math.abs(x) < 0.2 && y > 1.6 + (z - 0.7) * 0.42, () => 0.34, true, 0.055); yield; pick(44, (x, y, z) => z < -0.66 && y < 1.6 && y > 0.15, (x, y) => 0.26 + 0.12 * R(), true, 0.07); yield; for (const s of [-1, 1]) for (const f of [1, 0]) { pick(13, (x, y, z) => x * s > 0.05 && y > 0.03 && y < 0.24 && (z > 0.4) === !!f, () => 0.25, true, 0.03); yield; }
        M.s.tick = flames(M, at);
      } })
  });

  // ------------------------------------------------------------------ which one
  const D = () => window.AFK_DATA;
  function info(key) { const d = D(), C = d.COLLECTIBLES[key]; if (C && C.kind === 'mount') return C; for (const f in d.REALM_MOUNTS) if (d.REALM_MOUNTS[f].id === key) return d.REALM_MOUNTS[f]; return null; }
  function owned(S) { const d = D(), L = Object.keys(S.collection || {}).filter((k) => S.collection[k] && S.collection[k].n > 0 && d.COLLECTIBLES[k] && d.COLLECTIBLES[k].kind === 'mount'); return L.concat((S.realm && S.realm.mounts || []).filter((k) => !!info(k))); }
  // when it was earned (the hero's clock): a zone's from the collection, a war's from the record book's line about it
  function when(S, key) { const c = (S.collection || {})[key]; if (c) return c.t || 0; const n = info(key).name, L = S.records && S.records.timeline || []; for (let i = L.length - 1; i >= 0; i--) if (L[i].kind === 'war' && L[i].text === 'Earned the ' + n + '.') return L[i].t; return 0; }
  function chosen(S) {
    if (!S) return null; const v = S.settings && S.settings.mount; if (v === 'none') return null; const L = owned(S).filter((k) => MOUNTS[k]); if (v && L.includes(v)) return v;
    let b = null; L.forEach((k) => { if (!b || when(S, k) >= when(S, b)) b = k; }); return b;
  }

  // ------------------------------------------------------------------ the manager
  function create(o) {
    const T = o.T, D3 = o.D3, scene = o.scene, old = []; let want = null, cur = null, next = null, tm = 0;
    function* build(s) {
      const B = MOUNTS[s.key], M = { T, s }; let rootMesh = null;
      const pics = (m) => { ['map', 'normalMap', 'roughnessMap', 'emissiveMap'].forEach((k) => { if (m.material[k] && !s.pics.includes(m.material[k])) s.pics.push(m.material[k]); }); };
      M.wear = (m) => { m.scale.copy(rootMesh.scale); rootMesh.parent.add(m); m.updateMatrixWorld(true); m.bind(rootMesh.skeleton, rootMesh.bindMatrix); s.worn.push(m); pics(m); return m; };
      M.put = (q) => { s.G.add(q); s.put.push(q); q.traverse((m) => { if (m.isMesh || m.isPoints) pics(m); }); return q; };
      if (B.dc) {
        const list = D3.ROSTERS[B.dc[0]] || [], e = list.find((q) => q.nm === B.dc[1]) || B.dc[1], h = s.h = D3.creature(e, {}); if (!h) return false; h.ready.then(() => { s.there = true; }); while (!s.there) yield 'wait'; if (h.failed || !(h.height > 0) || h.model !== 'kit') return false;
        h.play('idle'); h.update(0.01); s.rig = h.e.rig; rootMesh = s.rig.skf; s.G.add(h.object3D); s.G.scale.setScalar(B.tall * U / h.height); s.tall = B.tall; yield;
        // (its own copy of the skin's list, the numbers themselves shared with the creature: `soft` lets the neck's base stay with the chest, so it can bend far down)
        const g0 = rootMesh.geometry, g = new T.BufferGeometry(); for (const k in g0.attributes) { const a = g0.attributes[k]; g.setAttribute(k, a.isInterleavedBufferAttribute ? a.clone() : new a.constructor(a.array, a.itemSize, a.normalized)); } if (g0.index) g.setIndex(new g0.index.constructor(g0.index.array, 1)); g.boundingBox = g0.boundingBox; g.boundingSphere = g0.boundingSphere;
        if (B.shape || B.smooth || B.seam) yield* remould(T, g, B, g0);
        if (B.soft) { const p = g.attributes.position, J = g0.attributes.skinIndex, W = g0.attributes.skinWeight, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const t = B.soft(p.getX(i), p.getY(i), p.getZ(i)), w = {}; for (let k = 0; k < 4; k++) { const j = J.getComponent(i, k), v = W.getComponent(i, k); if (!(v > 0)) continue; if ((B.necks || [2, 3]).includes(j)) { w[j] = (w[j] || 0) + v * t; w[1] = (w[1] || 0) + v * (1 - t); } else w[j] = (w[j] || 0) + v; }
          const L = Object.keys(w).map((j) => [+j, w[j]]).sort((a, b) => b[1] - a[1]).slice(0, 4); let sum = 0; L.forEach((q) => { sum += q[1]; }); L.forEach((q, k) => { si[i * 4 + k] = q[0]; sw[i * 4 + k] = q[1] / sum; }); if (i % 3000 === 2999) yield; } g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); }
        rootMesh.geometry = g; s.geo = g; yield;
        if (B.coat) { if (!g.attributes.aCoat) { const p = g.attributes.position, S0 = yield* Skin(g, g0), a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const c = B.coat.of(p.getX(i), p.getY(i), p.getZ(i), S0.dom[i]); a[i * 2] = c[0]; a[i * 2 + 1] = c[1]; } g.setAttribute('aCoat', new T.BufferAttribute(a, 2)); } recolour(rootMesh, s.key, B.coat.glsl, B.coat.k, B.coat.pars); s.mats.push(rootMesh.material); }
        if (B.eyes) { const em = new T.MeshStandardMaterial({ color: B.eyes, emissive: B.eyes, emissiveIntensity: 0.16, roughness: 0.12 }); s.mats.push(em); s.rig.head.traverse((m) => { if (m.isMesh && m !== rootMesh && !m.isSkinnedMesh) { m.material = em; m.scale.multiplyScalar(0.72); } }); }
        yield; M.skin = yield* Skin(g, g0); yield; M.main = rootMesh;
        if (B.tack) yield* B.tack(M);
      } else {
        let got = 0; HERE.load(B.still).then((g) => { got = g || -1; }); while (!got) yield 'wait'; if (got === -1) return false; let me = null; got.traverse((m) => { if (m.isMesh) me = me || m; });
        const src = me.geometry, P = src.attributes.position, n = P.count, g = new T.BufferGeometry(), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), gl = new Float32Array(n * 3); yield;
        for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = B.weigh(x, y, z); let t = 0; w.forEach((q) => { t += q[1]; }); w.forEach((q, k) => { si[i * 4 + k] = q[0]; sw[i * 4 + k] = q[1] / t; }); if (B.glow) gl.set(B.glow(x, y, z), i * 3); if (i % 5000 === 4999) yield; }
        g.setAttribute('position', new T.BufferAttribute(P.array, 3)); g.setAttribute('normal', new T.BufferAttribute(src.attributes.normal.array, 3, true)); g.setAttribute('uv', new T.BufferAttribute(src.attributes.uv.array, 2, true)); g.setIndex(new T.BufferAttribute(src.index.array, 1)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setAttribute('aGlow', new T.BufferAttribute(gl, 3)); yield; if (B.shape || B.smooth) yield* remould(T, g, B);
        const bones = B.bones.map((b) => { const q = new T.Bone(); q.name = 'afkMount:' + b[0]; return q; }); B.bones.forEach((b, i) => { const p = b[1] < 0 ? null : B.bones[b[1]]; bones[i].position.set(b[2] - (p ? p[2] : 0), b[3] - (p ? p[3] : 0), b[4] - (p ? p[4] : 0)); if (p) bones[b[1]].add(bones[i]); }); s.b = {}; B.bones.forEach((b, i) => { s.b[b[0]] = bones[i]; bones[i].userData.p0 = bones[i].position.clone(); });
        const mt = me.material.clone(); mt.name = 'afkMount:' + s.key; mt.userData = {}; s.glow = { value: 1 }; if (B.shade) shaded(mt, s, B.shade);
        const m = rootMesh = new T.SkinnedMesh(g, mt); m.name = 'afkMount:' + s.key; m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new T.Skeleton(bones)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.G.add(m); s.worn.push(m); s.mats.push(mt); const bx = src.boundingBox; s.G.scale.setScalar(U * (B.wide ? B.wide / (bx.max.x - bx.min.x) : B.tall / bx.max.y)); s.tall = B.tall; s.pics.push(mt.map, mt.normalMap, mt.roughnessMap); if (B.turn) s.G.children[0].rotation.y = B.turn; yield;
        if (B.tack) { M.main = m; M.skin = yield* Skin(g); yield; yield* B.tack(M); }
      }
      s.G.traverse((m) => { if (m.isMesh) { if (!m.material.transparent) m.castShadow = m.receiveShadow = true; s.tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }); s.main = rootMesh; return true;
    }
    function free(s) { if (!s) return; if (s.G.parent) s.G.parent.remove(s.G); s.worn.forEach((m) => { m.geometry.dispose(); if (m.skeleton && m === s.main) m.skeleton.dispose(); if (m.parent) m.parent.remove(m); }); s.put.forEach((q) => q.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material && !m.material.userData.keep) m.material.dispose(); })); s.mats.forEach((m) => (Array.isArray(m) ? m : [m]).forEach((q) => q.dispose())); if (s.geo) s.geo.dispose(); if (s.h) try { s.h.dispose(); } catch (e) { /* gone */ } }
    function set(key) {
      key = key && MOUNTS[key] ? key : null; if (key === want) return; want = key; if (next) { old.push(next); next = null; } if (!key) { if (cur) old.push(cur); cur = null; return; }
      if (cur && cur.key === key) return; next = { key, G: new T.Group(), worn: [], put: [], mats: [], pics: [], tris: 0, top: 0, n: 0, slow: [], t0: performance.now(), look: {}, seed: 3 + key.length }; next.G.name = 'afkMount'; next.it = build(next);
    }
    function work(v) {
      const s = next; if (!s || v.busy && v.busy() && s.it && s.waited) { if (s) s.waited = false; return; } const t0 = performance.now(), Q = window.AFKPics; s.waited = true;
      if (s.it) { let r; try { do { const t1 = performance.now(); r = s.it.next(); const t2 = performance.now() - t1; if (t2 > 4) s.slow.push([s.n, +t2.toFixed(1)]); s.n++; s.top = Math.max(s.top, t2); } while (!r.done && r.value !== 'wait' && performance.now() - t0 < 4); } catch (e) { console.warn('mount: ' + (e && e.stack || e)); r = { done: true, value: false }; } if (r.done) { s.it = null; if (!r.value) { old.push(s); next = null; } } return; }
      if (!s.asked) { s.asked = true; try { s.wait = Array.from(v.R.compile(s.G, v.cam, scene)); } catch (e) { s.wait = []; } s.askT = t0; return; }
      if (Q && t0 - s.askT < 8000) { const a = Q.send(v.R, s.pics), b = Q.linked(v.R, s.wait); if (!a || !b) return; }
      s.readyMs = Math.round(performance.now() - s.t0); if (cur) old.push(cur); cur = s; next = null; s.G.visible = false; scene.add(s.G);
    }
    // what it is about: it stands and looks about, dozes with its head low, crops at the ground, or lifts its head at a fall. Everything eased, nothing leaps
    function live(s, dt, v) {
      const L = s.look, R = L.R || (L.R = rng(s.seed * 7919)); if (L.stir > 0) L.stir -= dt; if (!(L.t > 0)) { const k = R(), was = L.pose; L.pose = was === 'graze' || k < 0.45 ? 'stand' : k < 0.8 ? 'graze' : 'doze'; L.t = L.pose === 'stand' ? 5 + R() * 7 : 7 + R() * 9; L.yaw = (R() - 0.5) * 0.7; } L.t -= dt;
      const po = L.stir > 0 ? 'look' : L.pose, low = MOUNTS[s.key].low, W = { stand: [0, L.yaw, 0], look: [-0.22, 0.42, 0.06], graze: [1, (L.yaw || 0) * 0.35, -0.1], doze: [0.38, 0, 0.12] }[po], e = (a, r) => 1 - Math.exp(-dt * r * a), k = e(1, po === 'look' ? 3.2 : 1.1);
      L.n = mix(L.n || 0, W[0], k); L.y = mix(L.y || 0, W[1], k * 0.8); L.h = mix(L.h || 0, W[2], k); const nib = sm(0.8, 1, L.n), t = tm + s.seed, br = Math.sin(t * 1.5); const K = { s, b: s.b, rig: s.rig, main: s.main, t, dt, n: L.n, y: L.y, h: L.h, nib, br, low, L }, own = MOUNTS[s.key].live; void v;
      if (s.h) { s.h.update(dt); if (s.rig.breath) s.rig.breath.visible = false; const r = s.rig, q = r.kitK ? 1 : 1; r.neck.rotation.x += L.n * low * 0.72 * q; r.neck.rotation.y = L.y * 0.6; r.neck.rotation.z = 0; r.head.rotation.x += L.n * low * 0.42 + L.h + nib * 0.05 * Math.sin(t * 3.1); r.head.rotation.y = r.head.rotation.y * (1 - Math.min(1, Math.abs(L.n))) + L.y * 0.4; if (r.jaw) r.jaw.rotation.x = nib * 0.1 * Math.max(0, Math.sin(t * 6.2)); if (own) own(K); }
      else if (own) own(K);
      else { const b = s.b, sw = Math.sin(t * 0.31) * 0.012, f = Math.pow(Math.max(0, Math.sin(t * 0.77)), 24), flick = (u) => Math.pow(Math.max(0, Math.sin(t * u)), 30);
        b.trunk.position.set(b.trunk.userData.p0.x + sw, b.trunk.userData.p0.y - 0.005 - 0.004 * Math.cos(t * 0.62), b.trunk.userData.p0.z); b.trunk.rotation.z = -sw * 0.8; b.belly.scale.set(1 + 0.012 * br, 1 + 0.006 * br, 1);
        b.neck.rotation.set(L.n * low * 0.62 + 0.012 * br, L.y * 0.3, 0); b.neck2.rotation.set(L.n * low * 0.5, L.y * 0.32, 0); b.head.rotation.set(L.n * low * 0.2 + L.h + 0.02 * Math.sin(t * 0.9) + nib * 0.04 * Math.sin(t * 3.3), L.y * 0.3, 0.03 * Math.sin(t * 0.53));
        b.earL.rotation.set(-0.35 * flick(0.9), 0.5 * flick(0.61), 0); b.earR.rotation.set(-0.35 * flick(0.73), -0.5 * flick(1.07), 0); b.tail.rotation.set(0.02 * br, 0, 0.05 * Math.sin(t * 0.8) + 0.2 * f * Math.sin(t * 7)); b.tail2.rotation.set(0.05 * Math.sin(t * 0.7 + 1), 0, 0.07 * Math.sin(t * 0.8 - 0.7) + 0.22 * f * Math.sin(t * 7 - 0.9)); b.tail3.rotation.set(0, 0, 0.08 * Math.sin(t * 0.8 - 1.5) + 0.18 * f * Math.sin(t * 7 - 1.8));
        for (let i = 0; i < 4; i++) b['lamp' + i].rotation.set(0.035 * Math.sin(t * 1.9 + i * 1.7), 0, sw * 2 + 0.02 * Math.sin(t * 2.3 + i)); s.glow.value = 1.5 * (0.88 + 0.08 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 5.3 + 1)); }
      if (s.tick) s.tick(K); L.now = po;
    }
    return {
      set, stir() { if (cur) cur.look.stir = 2.6 + 1.2 * Math.abs(Math.sin(tm)); },
      frame(dt, v) {
        tm += dt; UT.value = tm; if (old.length) free(old.shift()); work(v); if (!cur) return; const p = v.spot, on = !!(p && v.up); cur.G.visible = on; if (!on) return;
        // (beside a small hero a slightly smaller animal: a Gnome could not climb a man's)
        const k = mix(1, Math.min(1.05, v.size || 1), 0.3); if (!cur.k0) cur.k0 = cur.G.scale.x; cur.G.scale.setScalar(cur.k0 * k); const f = MOUNTS[cur.key].off || [0, 0]; cur.G.position.set(p.x + f[0], 0, p.z + f[1]); cur.G.rotation.y = p.rot; live(cur, dt, v);
      },
      info() {
        const s = cur || next; if (!s) return null; let box = null; if (cur && cur.G.visible) { const bx = new T.Box3(), v = new T.Vector3(), m = cur.main, P = m.geometry.attributes.position; cur.G.updateMatrixWorld(true); for (let i = 0; i < P.count; i += 7) { m.getVertexPosition(i, v); bx.expandByPoint(v.applyMatrix4(m.matrixWorld)); } box = [bx.min.toArray(), bx.max.toArray()].map((a) => a.map((q) => +q.toFixed(3))); }
        return { key: s.key, name: (info(s.key) || {}).name, want, shown: !!(cur && cur.G.visible), building: !!next, x: +s.G.position.x.toFixed(2), z: +s.G.position.z.toFixed(2), box, pose: s.look.now || null, tris: Math.round(s.tris), worn: s.worn.map((m) => m.name.replace('afkMount:', '')), readyMs: s.readyMs || 0, step: +s.top.toFixed(1), slow: s.slow };
      },
      pose(k, t) { if (cur) { cur.look.pose = k; cur.look.t = t || 60; } },   // (tests and pictures)
      dispose() { set(null); old.forEach(free); old.length = 0; }
    };
  }
  window.AFKMount = { MOUNTS, SPOTS, spot, create, owned, chosen, add: (k, line) => { MOUNTS[k] = line; }, kit: { U, BACK, sm, mix, rng, Skin, Piece, finish, taut, strap, cloth, saddle, canvas, grain, STUFF, stuff, ahead, recolour, UT }, ready: (k) => !!MOUNTS[k], name: (k) => (info(k) || {}).name || '' };
})();
