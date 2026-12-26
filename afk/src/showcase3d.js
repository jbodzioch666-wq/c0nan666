/* ==========================================================================
 * DEPTHCRAWL AFK - showcase3d.js  (AFKShow: the turning pillars of the realm's hall that show one big piece at a time; used by realm3d.js)
 * ==========================================================================
 * Collection, Titles and Achievements each have a pillar of eight sides in the hall. The side toward the room carries the shown piece, lit; the ones
 * beside it are half turned away, in less light; the next and the one after are hung on the sides nobody sees yet, so a step is only the pillar turning.
 * No words here: the caption is the page's (ui.js `.showcap`), and what is shown comes as data from realmui.js (RX.show).
 *
 *   var c = AFKShow.create(P, kit, { x, z, kind });     a pillar at x, z (units); kit: { stone (a material with vertex colours), env (a mirrored picture), wood, brass, paint (realm3d's) }
 *     c.set({ at, n, i, win })                          win: the five pieces round the shown one (win[2]), plain JSON; i of n: which way to turn
 *     c.frame(dt), c.info(), AFKShow.FACE (how far out a side is), .MID (the height of a piece's middle)
 *   a piece:  { k: its key, kind: 'find', id, mount, got }                        art/hall/grand.js, and grand2.js for those in TWO (tools/afk-hall): the house's bronzes and trophies, made for a near look
 *             { k, kind: 'medal', cat, metal: bronze|silver|gold|iron }           art/hall/medals.js: a true relief for each category
 *             { k, kind: 'shield', id, held, faction }                            the realm's own shield (rl_shield), painted when somebody holds the title
 *             { k, kind: 'banner', faction, cat }                                 a title of the hero's own: a hanging in the faction's colours, its emblem in gold thread
 * A missing file: the stand without its piece (the caption still says all).
 * ========================================================================== */
(function () {
  'use strict';
  if (!window.AFKPlaces) return;
  const PI = Math.PI, FACE = 0.86, OUT = 0.3, LEDGE = 0.66, MID = LEDGE + 0.36, HIGH = 0.56, WIDE = 0.6, TOP = 1.62;   // (units: OUT how deep the ledge is, HIGH and WIDE the most a piece takes)
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rng = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; };

  // ------------------------------------------------------------------ the two files
  const FILES = {}, picture = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
  function file(name) {
    return FILES[name] || (FILES[name] = new Promise((ok) => {
      const s = document.createElement('script'); s.src = 'art/hall/' + name + '.js'; s.async = true; s.onerror = () => ok(null);
      s.onload = () => { const f = (window.AFKArt || {})['hall_' + name]; if (!f) return ok(null); const L = name === 'grand2' ? [] : name === 'grand' ? [['img', f.sheet.src]] : ['nx', 'ny', 'h', 'hollow'].map((k) => [k + 'I', f[k]]); Promise.all(L.map((q) => picture(q[1]).then((im) => { f[q[0]] = im; }))).then(() => ok(f), () => ok(null)); };
      document.head.appendChild(s);
    }));
  }
  // the pieces with pictures of their own (5_fine.py), those of them that lie in the second file (asked for when one of them is shown), and whichever file has a piece
  const TWO = /^(delvings_rare1|fen_rare1|rustgut_rare1|ashdune_trophy|rimefang_rare1|rimefang_trophy|undervault_rare1|undervault_trophy|cinderthrone_rare1|frostcrown_rare1|saltmarrow_trophy|rustgut_trophy)$/, FINE = { test: (id) => TWO.test(id) || /^(bramblewood_rare1|brinewrack_trophy|thornwild_rare1)$/.test(id) };
  const book = (id) => window.DecompressionStream ? file(TWO.test(id) ? 'grand2' : 'grand') : Promise.resolve(null);
  // a piece of grand.js as arrays (tools/afk-hall/3_pack.py says how it is laid down); unpacked by the browser off the page's thread
  async function unpack(d) {
    const s = atob(d.z), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
    const b = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), n = d.nv, m = d.nt, p = new Float32Array(n * 3), nn = new Float32Array(n * 3), c = new Float32Array(n), I = new Uint16Array(m * 3); let o = 0;
    for (let a = 0; a < 3; a++, o += n * 2) for (let i = 0, v = 0; i < n; i++) { const z = b[o + i] << 8 | b[o + n + i]; v += (z >>> 1) ^ -(z & 1); p[i * 3 + a] = d.box[a] + (d.box[a + 3] - d.box[a]) * v / 2047; }
    for (let a = 0; a < 3; a++, o += n) for (let i = 0, v = 0; i < n; i++) { v = (v + b[o + i]) << 24 >> 24; nn[i * 3 + a] = v / 31; }
    for (let i = 0, v = 0; i < n; i++) { v = (v + b[o + i]) & 255; c[i] = v / 63; } o += n;
    for (let i = 0, top = 0; i < m; i++) for (let a = 0; a < 3; a++) { const v = top - (b[o + a * m * 2 + i] << 8 | b[o + a * m * 2 + m + i]); I[i * 3 + a] = v; if (v === top) top++; } o += m * 6;
    let uv = null; if (d.uv) { uv = new Float32Array(n * 2); for (let a = 0; a < 2; a++, o += n * 2) for (let i = 0, v = 0; i < n; i++) { const z = b[o + i] << 8 | b[o + n + i]; v += (z >>> 1) ^ -(z & 1); uv[i * 2 + a] = a ? 1 - v / 4095 : v / 4095; } }   // (a piece with a picture of its own: 5_fine.py)
    return { p, n: nn, c, I, uv };
  }

  // ------------------------------------------------------------------ shapes
  function geo(T, p, n, c, uv, I) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); if (n) g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3)); if (c) g.setAttribute('color', new T.BufferAttribute(new Float32Array(c), 3)); if (uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); if (I) g.setIndex(I); if (!n) g.computeVertexNormals(); return g; }
  // several shapes as one
  function join(T, L) { const p = [], n = [], c = [], uv = [], I = []; let v = 0; for (const g of L) { const a = g.attributes, k = a.position.count, ix = g.index; for (let i = 0; i < k * 3; i++) { p.push(a.position.array[i]); n.push(a.normal.array[i]); c.push(a.color ? a.color.array[i] : 1); } for (let i = 0; i < k * 2; i++) uv.push(a.uv ? a.uv.array[i] : 0); if (ix) for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + v); else for (let i = 0; i < k; i++) I.push(i + v); v += k; g.dispose(); } return geo(T, p, n, c, uv, I); }
  // the pillar's stone: a profile [[how far out, height, shade], ...] carried round the eight sides, each side flat, its picture running on in units
  function octagon(T, L) {
    const p = [], uv = [], c = [], n = [], I = []; let v = 0;
    for (let f = 0; f < 8; f++) for (let i = 0; i < L.length - 1; i++) {
      const A = L[i], B = L[i + 1], dr = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dr, dy) || 1, a = f * PI / 4, s = Math.sin(a), k = Math.cos(a), t = Math.tan(PI / 8);
      for (const [q, e] of [[A, -1], [A, 1], [B, 1], [B, -1]]) { const w = q[0] * t * e; p.push(s * q[0] + k * w, q[1], k * q[0] - s * w); n.push(s * dy / l, -dr / l, k * dy / l); uv.push(w + f * 0.71, (q[1] + q[0]) * 1); c.push(q[2], q[2], q[2]); }
      I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
    }
    return geo(T, p, n, c, uv, I);
  }
  function box(T, S, w, h, d, x, y, z, r) { const g = S.rbox(w, h, d, r || 0.006).clone(); g.translate(x, y, z); return g; }
  // a strip of cloth that follows pts ([y, z] from its top down), w wide, waved a little across
  function strip(T, pts, w, wave) { const p = [], uv = [], I = [], M = 12, n = pts.length; for (let j = 0; j < n; j++) for (let i = 0; i <= M; i++) { const u = i / M; p.push((u - 0.5) * w, pts[j][0], pts[j][1] + wave * Math.sin(u * 7 + j * 0.5)); uv.push(u, 1 - j / (n - 1)); if (j < n - 1 && i < M) { const a = j * (M + 1) + i; I.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); } } return geo(T, p, null, null, uv, I); }

  // ------------------------------------------------------------------ surfaces, one set a showing (freed with the place)
  const CLOTH = { finds: [46, 60, 50], medals: [34, 42, 70], firsts: [74, 32, 30] };
  function velvet(T, col, seed) { const N = 256, c = canvas(N, N), x = c.getContext('2d'), im = x.createImageData(N, N), R = rng(seed); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = (j * N + i) * 4, e = Math.max(Math.abs(i / N - 0.5), Math.abs(j / N - 0.5)) * 2, k = (0.9 + 0.12 * R() + 0.05 * Math.sin(i * 0.07 + Math.sin(j * 0.05) * 2)) * (1 - 0.42 * smooth(0.72, 1, e)); for (let a = 0; a < 3; a++) im.data[q + a] = clamp(col[a] * k, 0, 255); im.data[q + 3] = 255; } x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 }); }
  // (what stays while the place is shown hangs here, unseen: taken off a side it is not thrown away, and it goes with the place)
  function shelf(P) { if (P.showShelf) return P.showShelf; const g = new P.T.Group(), out = new P.T.Group(); g.visible = false; out.name = 'showShelf'; out.add(g); P.group.add(out); return (P.showShelf = { g, keep: new Set(), geo: new P.T.BufferGeometry(), M: {} }); }
  function keep(P, m) { const s = shelf(P); if (!s.keep.has(m)) { s.keep.add(m); s.g.add(new P.T.Mesh(s.geo, m)); } return m; }
  const kept = (P, name, make) => { const M = shelf(P).M; return M[name] || (M[name] = keep(P, make())); };
  const metal = (P, kit, name, col, rough, env, o) => kept(P, name, () => new P.T.MeshStandardMaterial(Object.assign({ color: new P.T.Color(col[0], col[1], col[2]), metalness: 0.95, roughness: rough, envMap: kit.env, envMapIntensity: env }, o)));

  // ------------------------------------------------------------------ a find: a bronze on a slab of slate, a trophy on a pin of brass
  const PATINA = { rimefang: [0.62, 0.62, 0.62], frostcrown: [0.6, 0.63, 0.68], crownkeep: [0.52, 0.5, 0.47], undervault: [0.6, 0.3, 0.17], wyrmspine: [0.5, 0.27, 0.16], cinderthrone: [0.24, 0.2, 0.2], barrows: [0.32, 0.3, 0.29], saltmarrow: [0.27, 0.4, 0.31], brinewrack: [0.25, 0.37, 0.36], abyss: [0.2, 0.27, 0.36], necropolis: [0.6, 0.5, 0.34], drownchapel: [0.62, 0.56, 0.44] }, BRONZE = [0.44, 0.25, 0.12];
  // a fine piece's own surface: its colours, its true shape as normals in its own axes, and where it is metal; decoded once, a new material a showing (freed with the side it hangs on)
  const PICS = new Map();
  async function fineMat(T, d, kit) {
    if (!PICS.has(d)) PICS.set(d, Promise.all([d.col, d.nrm, d.mr, d.glow].map((s) => s ? picture(s) : null)));
    const [c, n, m, l] = await PICS.get(d), tex = (im, srgb) => { const t = new T.Texture(im); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
    const o = { map: tex(c, true), normalMap: tex(n), normalMapType: T.ObjectSpaceNormalMap, vertexColors: true, metalness: d.metal || 0, roughness: d.rough, envMap: kit.env, envMapIntensity: d.env, shadowSide: T.DoubleSide }; if (m) { o.metalnessMap = o.roughnessMap = tex(m); o.metalness = 1; o.roughness = 1; }
    if (l) { o.emissiveMap = tex(l, true); o.emissive = new T.Color(1, 1, 1); o.emissiveIntensity = d.lit || 1; }   // (what is hot in it: molten stone, a glowing iron)
    const M = new T.MeshStandardMaterial(o); return l && window.AFKPost ? window.AFKPost.shine(M, 0.22) : M;
  }
  async function find(P, kit, it) {
    const T = P.T, F = await book(it.id), d = F && F[it.id], own = [], still = []; let hi = 0, w = 0.3, pin = 0.06, fx = 0;
    if (d) {
      const q = await unpack(d); if (P.dead) return null; const b = d.box, zone = it.id.replace(/_(mount|trophy|rare\d)$/, ''), t = it.mount ? PATINA[zone] || BRONZE : [1, 1, 1], C = new Float32Array(q.c.length * 3), n = F.sheet ? F.sheet.n : 1, uv = it.mount ? null : q.uv || new Float32Array(q.c.length * 2);
      const s = Math.min(HIGH * (it.mount ? 0.98 : 0.92) / (b[4] - b[1]), WIDE * 0.92 / (b[3] - b[0]));
      for (let i = 0; i < q.c.length; i++) { for (let a = 0; a < 3; a++) C[i * 3 + a] = t[a] * q.c[i]; if (uv && !q.uv) { uv[i * 2] = (d.at % n + 0.004 + (q.p[i * 3] - b[0]) / (b[3] - b[0]) * 0.992) / n; uv[i * 2 + 1] = 1 - (Math.floor(d.at / n) + 0.004 + (b[4] - q.p[i * 3 + 1]) / (b[4] - b[1]) * 0.992) / n; } }
      const zm = (b[2] + b[5]) / 2; for (let i = 0; i < q.p.length; i += 3) { q.p[i] *= s; q.p[i + 1] = (q.p[i + 1] - b[1]) * s; q.p[i + 2] = (q.p[i + 2] - (it.mount ? 0 : zm)) * s; }
      const g = geo(T, q.p, q.n, C, uv, new T.BufferAttribute(q.I, 1)), sheet = () => { const x = new T.Texture(F.img); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; x.needsUpdate = true; return x; };
      const fine = d.col && it.got ? await fineMat(T, d, kit) : null; if (P.dead) return null;
      const mat = fine ? fine : !it.got ? kept(P, 'shade', () => new T.MeshStandardMaterial({ color: 0x030304, roughness: 0.75, metalness: 0 })) : it.mount ? metal(P, kit, 'bronze', [0.74, 0.74, 0.74], 0.42, 1.15, { vertexColors: true })
        : (shelf(P).M.sheet || (shelf(P).M.sheet = sheet()), d.metal ? kept(P, 'gilt', () => new T.MeshStandardMaterial({ map: shelf(P).M.sheet, vertexColors: true, metalness: 0.8, roughness: 0.36, envMap: kit.env, envMapIntensity: 1.3 })) : kept(P, 'trophy', () => new T.MeshStandardMaterial({ map: shelf(P).M.sheet, vertexColors: true, metalness: 0.05, roughness: 0.55, envMap: kit.env, envMapIntensity: 0.5 })));
      hi = it.mount ? 0.045 : Math.max(0.06, (HIGH - (b[4] - b[1]) * s) / 2 + 0.04); const m = new T.Mesh(g, mat); m.position.y = hi; pin = hi + 0.06; if (!it.mount) { let lo = 9; for (let i = 0; i < q.p.length; i += 3) if (Math.abs(q.p[i]) < 0.035 && Math.abs(q.p[i + 2]) < 0.06) lo = Math.min(lo, q.p[i + 1]); if (lo < 9) pin = hi + lo + 0.03; } own.push(m); w = Math.min(0.5, (b[3] - b[0]) * s); if (it.mount) { let x0 = 9, x1 = -9; for (let i = 0; i < q.p.length; i += 3) if (q.p[i + 1] < 0.02) { x0 = Math.min(x0, q.p[i]); x1 = Math.max(x1, q.p[i]); } if (x1 > x0) { fx = (x0 + x1) / 2; w = (x1 - x0) * 1.2; } }
    }
    const slate = kept(P, 'slate', () => new T.MeshStandardMaterial({ color: 0x101115, roughness: 0.42, metalness: 0 })), brass = metal(P, kit, 'brass', [0.62, 0.42, 0.16], 0.34, 1);
    if (it.mount) still.push(new T.Mesh(join(T, [box(T, P.S, Math.max(0.3, w), 0.045, 0.24, fx, 0.0225, 0, 0.008)]), slate));
    else { still.push(new T.Mesh(new T.LatheGeometry([[0, 0.034], [0.075, 0.032], [0.088, 0.024], [0.09, 0], [0, 0]].reverse().map((v) => new T.Vector2(v[0], v[1])), 40), slate)); still.push(new T.Mesh(join(T, [new T.CylinderGeometry(0.006, 0.006, pin, 12).translate(0, pin / 2, 0), new T.LatheGeometry([[0.018, 0.033], [0.017, 0.042], [0.008, 0.048], [0, 0.049]].map((v) => new T.Vector2(v[0], v[1])), 20)]), brass)); }
    return { own, still, y: LEDGE, z: FACE + OUT * 0.5, turn: it.got ? it.mount ? [0.42, 0.3] : [0.3, 0.24] : [0.12, 0.2], bare: !d };
  }

  // ------------------------------------------------------------------ a medal: struck metal with the category's own relief, on its ribbon
  const COIN = { bronze: [[0.66, 0.33, 0.15], 0.36, 1.25], silver: [[0.8, 0.82, 0.86], 0.3, 1.2], gold: [[1.0, 0.68, 0.24], 0.28, 1.3], iron: [[0.17, 0.17, 0.185], 0.58, 0.75] }, RIB = { bronze: ['#5a2018', '#a8763a'], silver: ['#24375c', '#b4bac6'], gold: ['#5a1c22', '#d8a83c'], iron: ['#2b2a2c', '#4a484a'] };
  const RAD = 0.232, IN = 0.86;
  // the category's maps out of the sheets: its slopes as a normal map, its hollows dark (old polish stays in them), its heights for the mesh
  async function strike(P, cat) {
    const S = shelf(P), K = 'die:' + cat; if (S.M[K]) return S.M[K];
    return (S.M[K] = (async () => {
      const F = await file('medals'), i = F ? F.ids.indexOf(cat) : -1; if (i < 0 || P.dead) return null; const T = P.T, n = F.n, cell = (im, N) => { const c = canvas(N, N), x = c.getContext('2d'), s = im.width / n; x.drawImage(im, i % n * s, Math.floor(i / n) * s, s, s, 0, 0, N, N); return [c, x.getImageData(0, 0, N, N)]; }, wait = () => new Promise((r) => setTimeout(r, 8));
      const N = 512, a = cell(F.nxI, N)[1].data; await wait(); const b = cell(F.nyI, N)[1].data; await wait(); const nc = canvas(N, N), nx = nc.getContext('2d'), out = nx.createImageData(N, N), o = out.data;
      for (let q = 0; q < o.length; q += 4) { const u = a[q] / 127.5 - 1, v = b[q] / 127.5 - 1; o[q] = a[q]; o[q + 1] = b[q]; o[q + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - u * u - v * v)); o[q + 3] = 255; } nx.putImageData(out, 0, 0); await wait();
      const [hc, hd] = cell(F.hollowI, N), R = rng(i + 5), D = hd.data; for (let q = 0; q < D.length; q += 4) { const k = clamp((D[q] / 255 * 0.9 + 0.1) * (0.94 + R() * 0.1), 0, 1); D[q] = D[q + 1] = D[q + 2] = 255 * Math.pow(k, 1.1); } hc.getContext('2d').putImageData(hd, 0, 0);
      const tex = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }, H = cell(F.hI, 128)[1].data;
      return P.dead ? null : { nrm: tex(nc), map: tex(hc, true), H, deep: F.deep, cv: hc, nc };
    })());
  }
  // the disc: rings out from the middle, raised by the relief; a beaded rim; its edge and back
  function disc(T, die) {
    const L = [], RN = 54, SG = 128, p = [], n = [], uv = [], c = [], I = [], h = (u, v) => { const x = clamp((u * 0.5 + 0.5) * 128 - 0.5, 0, 126.99), y = clamp((0.5 - v * 0.5) * 128 - 0.5, 0, 126.99), i = x | 0, j = y | 0, fx = x - i, fy = y - j, H = (a, b) => die.H[(b * 128 + a) * 4] / 255; return (H(i, j) * (1 - fx) + H(i + 1, j) * fx) * (1 - fy) + (H(i, j + 1) * (1 - fx) + H(i + 1, j + 1) * fx) * fy; };
    for (let r = 0; r <= RN; r++) for (let s = 0; s <= SG; s++) { const a = s / SG * PI * 2, q = r / RN * IN, x = Math.cos(a) * q, y = Math.sin(a) * q, k = q / 0.9; p.push(x * RAD, y * RAD, die ? h(x / 0.9, y / 0.9) * die.deep * 0.9 * RAD : 0); n.push(0, 0, 1); uv.push(x / 0.9 * 0.5 + 0.5, y / 0.9 * 0.5 + 0.5); const e = 1 - 0.35 * smooth(0.86, 0.955, k); c.push(e, e, e); }
    for (let r = 0; r < RN; r++) for (let s = 0; s < SG; s++) { const a = r * (SG + 1) + s, b = a + SG + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    L.push(geo(T, p, n, c, uv, I));
    // (the picture is plain at its corner: the rim takes its point there)
    const plain = (g, k) => { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, 0.02, 0.02); g.setAttribute('color', new T.BufferAttribute(new Float32Array(U.count * 3).fill(k || 1), 3)); return g; };
    const rim = [[0.86, 0], [0.868, 0.02], [0.885, 0.034], [0.905, 0.03], [0.912, 0.018], [0.95, 0.018], [0.957, 0.05], [0.968, 0.064], [0.988, 0.064], [1, 0.05], [1.004, 0.03], [1.004, -0.05], [0.99, -0.07], [0, -0.07]].map((v) => new T.Vector2(v[0] * RAD, v[1] * RAD * 1.5)); L.push(plain(new T.LatheGeometry(rim.reverse(), 128).rotateX(PI / 2)));
    for (let i = 0; i < 72; i++) { const a = i / 72 * PI * 2; L.push(plain(new T.SphereGeometry(0.0145 * RAD, 7, 5).translate(Math.cos(a) * 0.931 * RAD, Math.sin(a) * 0.931 * RAD, 0.03 * RAD))); }
    // (the eye it hangs by)
    L.push(plain(new T.TorusGeometry(0.075 * RAD, 0.028 * RAD, 10, 24).translate(0, 1.06 * RAD, 0))); return join(T, L);
  }
  function ribbon(T, m) { const c = canvas(128, 256), x = c.getContext('2d'), R = rng(9), [a, b] = RIB[m]; x.fillStyle = a; x.fillRect(0, 0, 128, 256); x.fillStyle = b; for (const [u, w] of [[8, 7], [113, 7], [55, 18]]) x.fillRect(u, 0, w, 256); for (let i = 0; i < 256; i++) { x.fillStyle = 'rgba(0,0,0,' + (0.05 + R() * 0.13) + ')'; x.fillRect(0, i, 128, 0.6 + R()); x.fillStyle = 'rgba(255,240,220,' + R() * 0.05 + ')'; x.fillRect(i / 2, 0, 0.5, 256); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshStandardMaterial({ map: t, roughness: 0.62, side: T.DoubleSide }); }
  async function medal(P, kit, it) {
    const T = P.T, die = await strike(P, it.cat); if (P.dead) return null; const S = shelf(P), C = COIN[it.metal] || COIN.iron, gk = 'disc:' + it.cat, own = [], still = [], top = MID + HIGH / 2 - 0.012, yc = -0.13 - RAD;
    if (!S.M[gk]) { S.M[gk] = disc(T, die); S.g.add(new T.Mesh(S.M[gk], S.g.children.length ? S.g.children[0].material : new T.MeshBasicMaterial())); }
    const m = new T.Mesh(S.M[gk], metal(P, kit, 'coin:' + it.metal + it.cat, C[0], C[1], C[2], { vertexColors: true, map: die ? die.map : null, normalMap: die ? die.nrm : null, normalScale: new T.Vector2(1.15, 1.15) })); m.position.y = yc; m.userData.afkShared = true; own.push(m);
    const cl = kept(P, 'ribbon:' + it.metal, () => ribbon(T, it.metal)), brass = metal(P, kit, 'brass', [0.62, 0.42, 0.16], 0.34, 1);
    // (one fold over the bar, both its ends drawn together in the ring)
    const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([-0.112 * t, 0.012 * (1 - t) + 0.004]); } const f = strip(T, pts, 0.15, 0.0018), q = f.attributes.position; for (let i = 0; i < q.count; i++) { const v = clamp(-q.getY(i) / 0.112, 0, 1); q.setX(i, q.getX(i) * (1 - 0.62 * smooth(0.35, 1, v))); q.setZ(i, q.getZ(i) + 0.007 * smooth(0.3, 1, v) * Math.cos(q.getX(i) * 150)); } f.computeVertexNormals(); own.push(new T.Mesh(f, cl));
    own.push(new T.Mesh(new T.TorusGeometry(0.02, 0.0036, 10, 28).rotateY(PI / 2 - 0.5).translate(0, -0.118, 0.002), brass));
    still.push(new T.Mesh(join(T, [new T.CylinderGeometry(0.0085, 0.0085, 0.2, 16).rotateZ(PI / 2), new T.SphereGeometry(0.015, 16, 12).translate(0.105, 0, 0), new T.SphereGeometry(0.015, 16, 12).translate(-0.105, 0, 0), new T.CylinderGeometry(0.006, 0.006, 0.06, 10).rotateX(PI / 2).translate(0.075, 0, -0.03), new T.CylinderGeometry(0.006, 0.006, 0.06, 10).rotateX(PI / 2).translate(-0.075, 0, -0.03)]), brass));
    return { own, still, y: top, z: FACE + 0.068, turn: [0, 0.3], hang: 0.02, shared: true, bare: !die };
  }

  // ------------------------------------------------------------------ a title: the realm's shield, or a hanging of the hero's own
  function banner(P, kit, it, die) {
    const T = P.T, C = kit.colours[it.faction], W = 512, H = 640, c = canvas(W, H), x = c.getContext('2d'), css = (v, k) => 'rgb(' + v.map((q) => Math.round(clamp(q * k, 0, 255))).join(',') + ')', R = rng(it.k.length * 77 + 5);
    x.fillStyle = css(C.field, 1.5); x.fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) { const r = 40 + R() * 120, px = R() * W, py = R() * H, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, R() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
    x.strokeStyle = css(C.edge, 1.15); x.lineWidth = 16; x.strokeRect(26, -30, W - 52, H - 10); x.lineWidth = 4; x.strokeRect(48, -30, W - 96, H - 34);
    if (die) { const e = canvas(W, W), y = e.getContext('2d'); y.drawImage(die.nc, 0, 0); const D = y.getImageData(0, 0, W, W), q = D.data, s = css(C.sign, 1).match(/\d+/g).map(Number); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, a = die.H[((j >> 2) * 128 + (i >> 2)) * 4] / 255, l = clamp(0.62 - 0.55 * (q[k] / 127.5 - 1) + 0.6 * (q[k + 1] / 127.5 - 1), 0.22, 1.25) * (0.86 + 0.2 * ((i + j) % 6 < 3 ? 1 : 0)); for (let u = 0; u < 3; u++) q[k + u] = clamp(s[u] * l * 1.12, 0, 255); q[k + 3] = 255 * smooth(0.05, 0.2, a); } y.putImageData(D, 0, 0); x.drawImage(e, 62, 78, 388, 388); }
    const im = x.getImageData(0, 0, W, H), d = im.data; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, v = 0.93 + 0.09 * ((i & 1) ^ (j & 1)) + (R() - 0.5) * 0.09; d[k] *= v; d[k + 1] *= v; d[k + 2] *= v; } x.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const w = 0.42, h = HIGH - 0.03, N = 26, M = 30, p = [], uv = [], I = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const u = i / N - 0.5, v = j / M, y = -v * h + (v > 0.86 ? (v - 0.86) / 0.14 * (1 - Math.abs(u) * 2) * 0.052 : 0); p.push(u * w, y, 0.012 + v * 0.013 * Math.sin(u * 15 + 1) + 0.006 * v * Math.sin(u * 31)); uv.push(i / N, 1 - v); if (j < M && i < N) { const a = j * (N + 1) + i; I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
    const g = new T.Mesh(geo(T, p, null, null, uv, I), new T.MeshStandardMaterial({ map: t, roughness: 0.92, side: T.DoubleSide })), brass = metal(P, kit, 'brass', [0.62, 0.42, 0.16], 0.34, 1);
    const rod = new T.Mesh(join(T, [new T.CylinderGeometry(0.009, 0.009, w + 0.08, 16).rotateZ(PI / 2), new T.SphereGeometry(0.018, 16, 12).translate(w / 2 + 0.045, 0, 0), new T.SphereGeometry(0.018, 16, 12).translate(-w / 2 - 0.045, 0, 0), new T.CylinderGeometry(0.006, 0.006, 0.05, 10).rotateX(PI / 2).translate(w / 2 + 0.02, 0, -0.025), new T.CylinderGeometry(0.006, 0.006, 0.05, 10).rotateX(PI / 2).translate(-w / 2 - 0.02, 0, -0.025)]), brass);
    return { own: [g], still: [rod], y: MID + HIGH / 2 - 0.012, z: FACE + 0.05, turn: [0, 0], hang: 0.02 };
  }
  function shield(P, kit, it) {
    return new Promise((ok) => { const A = window.AFKProps; (A ? A.load('rl_shield') : Promise.resolve(null)).then((m) => {
      if (P.dead) return ok(null); if (!m) return ok({ own: [], still: [], y: MID, z: FACE, turn: [0, 0], bare: true });
      const T = P.T, b = new T.Box3().setFromObject(m), s = HIGH / (b.max.y - b.min.y), w = new T.Group(); m.position.set(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -b.min.z); w.add(m); w.scale.setScalar(s); kit.paint(P, m, it, w, (q) => keep(P, q)); ok({ own: [w], still: [], y: MID, z: FACE + 0.05, turn: [0, 0.13], hang: 0, shared: true });
    }); });
  }
  const MAKE = { find, medal, shield, banner: async (P, kit, it) => { const die = await strike(P, it.cat); return P.dead ? null : banner(P, kit, it, die); } };

  // ------------------------------------------------------------------ the pillar
  function create(P, kit, o) {
    const T = P.T, G = new T.Group(), root = P.add(new T.Group(), { x: o.x, z: o.z }), S = P.S, t8 = Math.tan(PI / 8), side = [], cloth = kept(P, 'cloth:' + o.kind, () => velvet(T, CLOTH[o.kind], 31)), brass = metal(P, kit, 'brass', [0.62, 0.42, 0.16], 0.34, 1); root.add(G);
    const R = FACE, E = FACE + OUT, C = {};
    P.add(new T.Mesh(octagon(T, [[E + 0.1, 0, 0.5], [E + 0.1, 0.07, 0.62], [E + 0.04, 0.12, 0.66], [E - 0.05, 0.14, 0.7], [E - 0.05, LEDGE - 0.13, 0.94], [E - 0.03, LEDGE - 0.12, 0.8], [E - 0.03, LEDGE - 0.095, 0.95], [E + 0.015, LEDGE - 0.06, 0.8], [E + 0.02, LEDGE - 0.012, 1], [E + 0.008, LEDGE, 1.05], [R + 0.02, LEDGE, 0.72], [R + 0.02, LEDGE + 0.03, 0.8], [R, LEDGE + 0.036, 0.9], [R, TOP - 0.2, 0.95], [R + 0.03, TOP - 0.17, 0.85], [R + 0.03, TOP - 0.13, 0.95], [R + 0.13, TOP - 0.05, 0.8], [R + 0.14, TOP, 0.95], [R - 0.1, TOP + 0.02, 0.7], [0.3, TOP + 0.1, 0.5]]), kit.stone), { into: G });
    const wide = R * t8 - 0.045, lo = LEDGE + 0.055, hi = TOP - 0.225, cy = (lo + hi) / 2, tall = hi - lo, cl = [], fr = [];
    for (let f = 0; f < 8; f++) { const m = new T.Matrix4().makeRotationY(f * PI / 4), g = new T.PlaneGeometry(wide * 2, tall).translate(0, cy, R + 0.004).applyMatrix4(m), L = []; cl.push(g); for (const s of [-1, 1]) L.push(box(T, S, 0.016, tall + 0.016, 0.018, s * wide, cy, R + 0.005, 0.005), box(T, S, wide * 2 + 0.016, 0.016, 0.018, 0, cy + s * tall / 2, R + 0.005, 0.005)); L.forEach((q) => fr.push(q.applyMatrix4(m))); const a = new T.Group(); a.rotation.y = f * PI / 4; G.add(a); side.push({ g: a, it: null, key: null }); }
    P.add(new T.Mesh(join(T, cl), cloth), { into: G, cast: false }); P.add(new T.Mesh(join(T, fr), brass), { into: G, cast: false });
    const shade = P.contact(0, 0, (E + 0.1) * 2.1, (E + 0.1) * 2.1, 1, root); void shade;
    let turn = 0, rot = 0, vel = 0, cur = null, held = 0, t = 0; const at = (j) => side[((turn + j) % 8 + 8) % 8];
    function clear(s) { if (s.hold) P.free(s.hold, shelf(P).keep); s.hold = s.own = null; s.key = null; s.it = null; s.ready = false; }
    function fill(s, it) {
      const k = it ? JSON.stringify(it) : null; if (s.key === k) return; clear(s); s.key = k; s.it = it; if (!it) { s.ready = true; return; }
      const hold = s.hold = new T.Group(), a = s.own = new T.Group(); s.g.add(hold); hold.add(a);
      (MAKE[it.kind] || find)(P, kit, it).then((q) => {
        if (!q || P.dead || s.key !== k || s.hold !== hold) return; hold.position.set(0, q.y, q.z); s.turn = q.turn; s.hang = q.hang; s.bare = q.bare; let n = q.own.length + q.still.length; const done = () => { if (!--n && s.key === k) s.ready = true; };
        q.own.forEach((m) => P.add(m, { into: a, onReady: done, shared: q.shared && m.userData.afkShared || m.isGroup })); q.still.forEach((m) => P.add(m, { into: hold, onReady: done })); if (!n) s.ready = true;
      }, (e) => { console.warn('showcase ' + it.k + ': ' + (e && e.stack || e)); s.ready = true; });
    }
    C.set = (d) => {
      const it = d.win[2]; if (!it) return; let s = 0;
      if (cur && cur.at !== d.at) { s = d.i - cur.i; const n = d.n; if (n > 5) { if (s > n / 2) s -= n; if (s < -n / 2) s += n; } if (cur.n !== n || Math.abs(s) > 2) s = 3 * Math.sign(s || 1); }
      turn += s; if (s) held = 0; cur = d; for (let j = -2; j <= 2; j++) if (Math.abs(j) < 2 || Math.abs(s) < 3) fill(at(j), d.win[j + 2]);
    };
    C.near = () => !!P.cam && Math.abs(P.cam.tx - o.x) < 3.4;
    C.frame = (dt) => {
      if (!C.near() && cur) return; t += dt; held += dt;
      // (it waits for the piece, not for long)
      const go = at(0).ready || held > 1.2, w = 9.5; if (go) for (let k = 0, h = Math.min(dt, 0.1) / 4; k < 4; k++) { vel += ((turn - rot) * w * w - vel * 2 * w * 0.92) * h; rot += vel * h; }
      const off = Math.abs(turn - rot); if (off < 0.6 && cur) { fill(at(-2), cur.win[0]); fill(at(2), cur.win[4]); } if (off < 0.05) for (let j = 3; j < 6; j++) if (at(j).key) clear(at(j));
      G.rotation.y = -rot * PI / 4 + 0.05 * Math.sin(t * 0.31);
      for (let j = -1; j <= 1; j++) { const s = at(j); if (!s.own || !s.turn) continue; s.own.rotation.y = s.turn[0] * (j ? 0 : 1) * 0.4 + s.turn[1] * Math.sin(t * 0.42 + 0.9) * (j ? 0.3 : 1); if (s.hang) s.own.rotation.z = s.hang * Math.sin(t * 0.9 + j); }
    };
    C.ready = () => !!cur && at(0).ready && Math.abs(turn - rot) < 0.06;
    C.info = () => ({ kind: o.kind, at: cur && cur.at, shown: at(0).it && at(0).it.k, piece: at(0).it, ready: C.ready(), bare: !!at(0).bare, sides: side.filter((s) => s.key).length, off: +(turn - rot).toFixed(3) });
    return C;
  }
  // a fine piece as a mesh of its own, in the size its file has it (about 0.42 across; the trophy hall of the house); null when there is none
  async function fine(T, id, env) {
    const F = await book(id), d = F && F[id]; if (!d || !d.col) return null; const q = await unpack(d), C = new Float32Array(q.c.length * 3); for (let i = 0; i < C.length; i++) C[i] = q.c[i / 3 | 0];
    return new T.Mesh(geo(T, q.p, q.n, C, q.uv, new T.BufferAttribute(q.I, 1)), await fineMat(T, d, { env }));
  }
  window.AFKShow = { create, fine, FINE, file, FACE, MID, LEDGE };
})();
