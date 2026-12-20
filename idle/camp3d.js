/* ==========================================================================
   Depthcrawl Idle - camp3d.js : the Camp, in 3D
   --------------------------------------------------------------------------
   One classic script, one global: DCCamp3D. It draws the camp the player
   builds at the mouth of the dungeon: a clearing at dusk under a rock face, the
   dark doorway of the dungeon in it, a campfire in the middle and seven plots
   round a trodden path. Each plot holds one building, drawn at its visual tier.
   It knows nothing of the game rules: the caller passes the levels and the job.

   DCCamp3D.IDS            the seven building ids, in plot order
   DCCamp3D.QUALITY        { high, medium, low } the settings of each level
   DCCamp3D.tierOf(level)  0 at level 0, 1 at 1-3, 2 at 4-7, 3 at 8-10
   DCCamp3D.available()    true when THREE is loaded and WebGL works
   DCCamp3D.create(o)      -> camp | null (no THREE / no WebGL)
       o = { canvas (required: the camp draws on it with a renderer of its own),
             quality: 'high'|'medium'|'low' (default medium), calm: reduced motion
             (default: the system's prefers-reduced-motion) }

   camp
     .setState({ levels: { forge, tavern, library, shrine, storehouse, apothecary, watchtower } 0..10,
                 job: null | { id, progress 0..1 } })
                       idempotent and cheap: only a building whose level changed is rebuilt (a few ms).
                       While job names a building it stands in scaffolding beside a pile of timber and stone, a
                       hammer at work; when the job's level starts a new tier the old building is taken down
                       and the new one rises piece by piece with progress. When the job ends (job null, the
                       new level given) the scaffolding goes and a puff of dust settles round the new building.
     .pick(clientX, clientY) -> id | null   the building (or empty plot) under that point of the page
     .select(id | null)      a ring of light on the ground round the plot, the camera leans toward it
     .selected               the id selected (or null)
     .start() / .stop()      its own requestAnimationFrame loop; stopped, nothing at all runs
     .running                true while the loop runs
     .frame(dt)              advance dt seconds and draw once (the loop calls it; for tests and stills)
     .resize()               fit the canvas's CSS size and the device pixel ratio (frame() also does, cheaply)
     .setQuality(q)          pixel ratio, shadows, particles and grass. (Antialiasing is fixed when the
                             canvas's WebGL context is made: by the quality given to the first create on it.)
     .quality
     .setCalm(b) / .calm     reduced motion: no camera drift, still banners, slow fire, little smoke, no sparks
     .info()                 { drawCalls, triangles, programs, geometries, textures, tiers: { id: tier },
                               levels, job, quality, calm, running, pixelRatio, size, particles, fires, lights, models,
                               owned: what it holds to free, cpuMs: its own frame time, avg and max ms }
     .resetCpu()             start cpuMs over
     .dispose(o)             frees every GPU resource it made and its renderer. The canvas keeps its WebGL
                             context (a later create on the same canvas uses it again) unless
                             o.loseContext is true.
     .renderer / .scene / .camera   for tests
   DCCamp3D.PLOTS          { id: { x, z, w, d, top, ry } } where each plot lies (ry turns its front to the fire)
   Note: the trees' wind clock is DC3D.scenery.tick(), one clock for every user of m3d.js; the camp ticks it
   while it runs, as the battle scenery does (each sets it from its own clock: the leaves may jump if both run at once).

   WHAT IS WHOSE: the buildings are built here in code, after the main game's own town buildings
   (v3Building, v3Roof: timber frames, jettied floors, plinths, moulded window frames, shuttered windows,
   barge boards; v3Barrel, v3Crate; the smithy's anvil and forge, v3Bench), with procedural PBR surfaces
   (colour and normal maps) made here. The trees, boulders and chipped stones are the game's own
   (DC3D.scenery from m3d.js), adopted as copies so nothing here is shared with the battle scene. The
   shrine's standing stone and the dungeon's doorway are models made from pictures (image-to-3D), in
   models/camp-menhir.js and models/camp-portal.js, loaded on demand (the camp builds without them).

   Units are metres. The campfire is at the origin, the rock face and the dungeon door at z = -20,
   the camera looks from +z, high and a little from the right.
   ========================================================================== */
(function () {
'use strict';

const IDS = ['forge', 'tavern', 'library', 'shrine', 'storehouse', 'apothecary', 'watchtower'];
function tierOf(lv) { lv = Math.round(+lv || 0); return lv <= 0 ? 0 : lv <= 3 ? 1 : lv <= 7 ? 2 : 3; }
const QUALITY = {
  //        pixel ratio cap, antialias (at the context's birth), shadow map, its size, soft shadows, particles x, grass blades
  high:   { name: 'High',   pr: 2,   aa: true,  shadows: true,  shadowSize: 2048, soft: true,  parts: 1,    grass: 1 },
  medium: { name: 'Medium', pr: 1.5, aa: true,  shadows: true,  shadowSize: 1024, soft: false, parts: 0.55, grass: 0.45 },
  low:    { name: 'Low',    pr: 1,   aa: false, shadows: false, shadowSize: 0,    soft: false, parts: 0.25, grass: 0 }
};
// the plots: where each building stands (x, z) and the size of its ground (w along its front, d deep); every building faces the fire
const PLOTS = {
  tavern:     { x: -9.6,  z: 8.6,   w: 8.4, d: 6.4, top: 8.5 },
  forge:      { x: -13.2, z: 0.2,   w: 7.0, d: 5.6, top: 9.0 },
  watchtower: { x: -12.6, z: -9.4,  w: 4.8, d: 4.8, top: 14.5 },
  storehouse: { x: -6.8,  z: -14.6, w: 7.4, d: 5.6, top: 8.5 },
  shrine:     { x: 6.8,   z: -14.8, w: 6.0, d: 6.0, top: 6.5 },
  library:    { x: 13.0,  z: -8.0,  w: 7.0, d: 5.8, top: 11.0 },
  apothecary: { x: 13.0,  z: 1.4,   w: 6.6, d: 5.4, top: 7.5 }
};
for (const id of IDS) { const p = PLOTS[id]; p.ry = Math.atan2(-p.x, -p.z); }
const CLIFF_Z = -20, DOOR_W = 3.2, DOOR_H = 3.6;
const LIGHTS = 6;                  // pooled point lights, always in the scene (a changed count would rebuild every shader)
const MAX_PARTS = 900, MAX_EMBERS = 260;

function available() {
  try { if (typeof window.THREE === 'undefined') return false; const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

// ------------------------------------------------------------------ noise and small helpers
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// value noise, tileable with an integer period P
function vnoise(x, y, P, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, P, s, oct) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < (oct || 4); i++) { t += a * vnoise(x * f, y * f, P * f, s + i * 17); n += a; a *= 0.5; f *= 2; } return t / n; }
// cellular (worley) cells, tileable: returns [d1, d2, cell id] for cells of P across
const CELL = [0, 0, 0];
function cells(x, y, P, s, jit) {
  const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0; jit = jit === undefined ? 0.8 : jit;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % P) + P) % P, wy = ((cy % P) + P) % P;
    const px = cx + 0.5 + (hash2(wx, wy, s) - 0.5) * jit, py = cy + 0.5 + (hash2(wx, wy, s + 7) - 0.5) * jit, d = Math.hypot(x - px, y - py);
    if (d < d1) { d2 = d1; d1 = d; id = wx * 131 + wy; } else if (d < d2) d2 = d;
  }
  CELL[0] = d1; CELL[1] = d2; CELL[2] = id; return CELL;
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }

// ------------------------------------------------------------------ surfaces: colour and height painted per pixel, a normal map from the height
// The pictures are made once a page (module cache) and become textures per camp.
const TEXC = {};
function paint(key, N, fn, nk) {
  if (TEXC[key]) return TEXC[key];
  const c = canvas(N), x = c.getContext('2d'), im = x.createImageData(N, N), H = new Float32Array(N * N), o = [0, 0, 0, 0], d = im.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    o[0] = o[1] = o[2] = 128; o[3] = 0.5; fn(i, j, o); const q = (j * N + i) * 4;
    d[q] = clamp(o[0], 0, 255); d[q + 1] = clamp(o[1], 0, 255); d[q + 2] = clamp(o[2], 0, 255); d[q + 3] = 255; H[j * N + i] = o[3];
  }
  x.putImageData(im, 0, 0);
  let nc = null;
  if (nk) {
    nc = canvas(N); const nx = nc.getContext('2d'), ni = nx.createImageData(N, N), nd = ni.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const L = H[j * N + (i + N - 1) % N], R = H[j * N + (i + 1) % N], U = H[((j + N - 1) % N) * N + i], D = H[((j + 1) % N) * N + i];
      let a = -(R - L) * nk, b = (D - U) * nk, cc = 1; const l = Math.hypot(a, b, cc); a /= l; b /= l; cc /= l; const q = (j * N + i) * 4;
      nd[q] = (a * 0.5 + 0.5) * 255; nd[q + 1] = (b * 0.5 + 0.5) * 255; nd[q + 2] = (cc * 0.5 + 0.5) * 255; nd[q + 3] = 255;
    }
    nx.putImageData(ni, 0, 0);
  }
  return (TEXC[key] = { c, n: nc });
}
const PAINT = {
  // timber: the grain runs along u. 256 px = 1 m
  wood: () => paint('wood', 256, (i, j, o) => {
    const g = fbm(i / 64, j / 3, 4, 3, 4), s = vnoise(i / 20, j / 1.4, 13, 5), crack = vnoise(i / 90, j / 0.9, 3, 9) > 0.86 ? 1 : 0, knot = cells(i / 64, j / 64, 4, 11, 0.9)[0];
    let k = 0.55 + g * 0.5 + s * 0.12 - crack * 0.3; const kn = knot < 0.12 ? 0.6 + knot * 3 : 1; k *= kn;
    o[0] = 118 * k; o[1] = 86 * k; o[2] = 58 * k; o[3] = 0.5 + (g - 0.5) * 0.6 + s * 0.15 - crack * 0.5 - (kn < 1 ? 0.2 : 0);
  }, 2.2),
  // boards along u, 0.25 m wide; 512 px = 2 m
  planks: () => paint('planks', 512, (i, j, o) => {
    const row = Math.floor(j / 64), ry = j % 64, off = hash2(row, 3, 21) * 512, seg = Math.floor(((i + off) % 512) / 256), bid = row * 7 + seg, bx = (i + off) % 256;
    const tint = 0.78 + hash2(bid, 1, 23) * 0.4, g = fbm(i / 48, j / 2.4, 8, 25 + bid, 4), crack = vnoise(i / 70, j / 0.7, 7, 27 + bid) > 0.88 ? 1 : 0;
    const gap = ry < 3 ? 1 : 0, joint = bx < 3 ? 1 : 0, nail = (Math.hypot(bx - 14, ry - 18) < 3 || Math.hypot(bx - 14, ry - 46) < 3) ? 1 : 0;
    let k = (0.6 + g * 0.45) * tint - crack * 0.25; if (gap || joint) k *= 0.25; if (nail) k = 0.3;
    const edge = Math.min(ry - 3, 63 - ry) < 4 ? 0.9 : 1;
    o[0] = 112 * k * edge; o[1] = 82 * k * edge; o[2] = 54 * k * edge; o[3] = (gap || joint) ? 0 : 0.55 + g * 0.3 - crack * 0.3 - (edge < 1 ? 0.12 : 0) + (nail ? 0.15 : 0);
  }, 3),
  // lime plaster, a little grimy; 256 px = 2 m
  plaster: () => paint('plaster', 256, (i, j, o) => {
    const g = fbm(i / 32, j / 32, 8, 31, 5), f = fbm(i / 6, j / 6, 43, 33, 2), crack = Math.abs(fbm(i / 40, j / 40, 7, 35, 3) - 0.5) < 0.012 ? 1 : 0;
    const k = 0.82 + g * 0.2 + f * 0.06 - crack * 0.25; o[0] = 214 * k; o[1] = 200 * k; o[2] = 172 * k; o[3] = 0.5 + g * 0.3 + f * 0.25 - crack * 0.4;
  }, 1.6),
  // dressed stone in courses: blocks 0.5 x 0.3 m; 512 px = 2 m
  ashlar: () => paint('ashlar', 512, (i, j, o) => {
    const ch = 77, row = Math.floor(j / ch), ry = j % ch, off = (row % 2) * 64 + hash2(row, 2, 41) * 30, bw = 128, bx = (i + off) % bw, col = Math.floor((i + off) / bw) % 4, bid = row * 5 + col;
    const m = Math.min(bx, bw - bx, ry, ch - ry), mortar = m < 3, tint = 0.82 + hash2(bid, 0, 43) * 0.3, warm = hash2(bid, 1, 45) * 0.12;
    const g = fbm(i / 24, j / 24, 21, 47, 4), chip = cells(i / 14, j / 14, 36, 49, 1)[0], pit = chip < 0.1 ? 0.75 : 1;
    let k = (0.62 + g * 0.42) * tint * pit; const bulge = Math.min(1, m / 9);
    if (mortar) { k = 0.42 + g * 0.15; o[0] = 150 * k; o[1] = 142 * k; o[2] = 128 * k; o[3] = 0.1; return; }
    o[0] = (158 + warm * 60) * k; o[1] = (150 + warm * 30) * k; o[2] = 136 * k; o[3] = 0.3 + bulge * 0.45 + g * 0.25 - (pit < 1 ? 0.12 : 0);
  }, 4),
  // fieldstone walling: rounded stones in mortar; 512 px = 2 m
  field: () => paint('field', 512, (i, j, o) => {
    const c = cells(i / 52, j / 38, 8, 51, 0.85), edge = c[1] - c[0], id = c[2], tint = 0.7 + hash2(id, 0, 53) * 0.45, hue = hash2(id, 1, 55);
    const g = fbm(i / 18, j / 18, 28, 57, 4);
    if (edge < 0.07) { const k = 0.38 + g * 0.2; o[0] = 140 * k; o[1] = 132 * k; o[2] = 118 * k; o[3] = 0.05; return; }
    const dome = Math.min(1, (edge - 0.07) / 0.3), k = (0.55 + g * 0.45) * tint * (0.82 + dome * 0.18);
    o[0] = (140 + hue * 30) * k; o[1] = (134 + hue * 10) * k; o[2] = (124 - hue * 10) * k; o[3] = 0.2 + Math.sqrt(dome) * 0.6 + g * 0.2;
  }, 4.5),
  // wooden shingles in rows down the slope (v), 0.22 m rows; 512 px = 2 m
  shingle: () => paint('shingle', 512, (i, j, o) => {
    const rh = 56, row = Math.floor(j / rh), ry = j % rh, off = hash2(row, 0, 61) * 100;
    let x = i + off, sid = 0, sx = 0, sw = 40; { let a = 0, n = 0; const L = (x % 512 + 512) % 512; while (a <= L && n < 40) { sw = 28 + hash2(row * 50 + n, 1, 63) * 30; if (a + sw > L) break; a += sw; n++; } sid = row * 50 + n; sx = L - a; }
    const tint = 0.7 + hash2(sid, 2, 65) * 0.45, g = fbm(i / 10, j / 40, 51, 67, 3), moss = smooth(0.62, 0.8, fbm(i / 60, j / 60, 9, 69, 3));
    const gap = sx < 2.2 || sx > sw - 1.2, low = ry / rh;          // (v down the image = down the slope: thick at the butt, the row above laps it)
    let k = (0.5 + g * 0.5) * tint * (0.6 + low * 0.45); if (gap) k *= 0.35;
    o[0] = lerp(104 * k, 84 * k, moss); o[1] = lerp(88 * k, 94 * k, moss); o[2] = lerp(72 * k, 60 * k, moss); o[3] = gap ? 0.05 : 0.15 + low * 0.7 + g * 0.15;
  }, 3.5),
  // thatch: straw down the slope in courses; 256 px = 1 m
  thatch: () => paint('thatch', 256, (i, j, o) => {
    const s = vnoise(i / 1.6, j / 26, 160, 71), s2 = vnoise(i / 3.5, j / 40, 73, 73), course = (j % 64) / 64, g = fbm(i / 40, j / 40, 6, 75, 3);
    const k = (0.45 + s * 0.4 + s2 * 0.25) * (0.75 + course * 0.3) * (0.8 + g * 0.3);
    o[0] = 170 * k; o[1] = 138 * k; o[2] = 84 * k; o[3] = s * 0.6 + course * 0.3 + s2 * 0.2;
  }, 3),
  // slates; 512 px = 2 m
  slate: () => paint('slate', 512, (i, j, o) => {
    const rh = 48, row = Math.floor(j / rh), ry = j % rh, off = (row % 2) * 40, sw = 80, sx = (i + off) % sw, sid = row * 9 + Math.floor((i + off) / sw);
    const tint = 0.75 + hash2(sid, 0, 81) * 0.4, g = fbm(i / 16, j / 30, 32, 83, 3), gap = sx < 2 || sx > sw - 2, low = ry / rh;
    let k = (0.55 + g * 0.4) * tint * (0.7 + low * 0.35); if (gap) k *= 0.3;
    o[0] = 74 * k; o[1] = 80 * k; o[2] = 92 * k; o[3] = gap ? 0 : 0.2 + low * 0.6 + g * 0.2;
  }, 3),
  // woven cloth, stained; 256 px = 1 m
  cloth: () => paint('cloth', 256, (i, j, o) => {
    const w = (Math.sin(i * Math.PI / 2) * 0.5 + 0.5) * 0.5 + (Math.sin(j * Math.PI / 2) * 0.5 + 0.5) * 0.5, g = fbm(i / 40, j / 40, 6, 91, 4), st = smooth(0.6, 0.78, fbm(i / 60, j / 60, 4, 93, 3));
    const k = (0.82 + w * 0.12 + g * 0.12) * (1 - st * 0.28); o[0] = 225 * k; o[1] = 214 * k; o[2] = 190 * k; o[3] = w * 0.5 + g * 0.3;
  }, 1.2),
  // the rock face; 512 px = 4 m
  rock: () => paint('rock', 512, (i, j, o) => {
    const g = fbm(i / 64, j / 64, 8, 101, 5), c = cells(i / 70, j / 46, 7, 103, 0.9), crack = smooth(0.07, 0.0, c[1] - c[0]), str = vnoise(i / 200, j / 9, 3, 105);
    const k = (0.5 + g * 0.55 + str * 0.1) * (1 - crack * 0.55);
    o[0] = 128 * k; o[1] = 122 * k; o[2] = 114 * k; o[3] = g * 0.8 + str * 0.15 - crack * 0.5 + (c[1] - c[0]) * 0.3;
  }, 5),
  // a rock face: beds of stone lying near level, warped, broken by upright joints into blocks, weathered; 512 px = 8 m
  cliff: () => paint('cliff', 512, (i, j, o) => {
    const w = (fbm(i / 128, j / 128, 4, 301, 3) - 0.5) * 110 + (fbm(i / 40, j / 40, 13, 311, 2) - 0.5) * 18, y = j + w, bed = y / 64, bf = bed - Math.floor(bed), bi = Math.floor(bed);
    const jt = cells(i / 85 + bi * 3.7, y / 170, 6, 303 + (bi & 7), 0.8), joint = smooth(0.045, 0.0, jt[1] - jt[0]) * (0.4 + 0.6 * hash2(Math.floor(jt[2] * 97), bi, 313)), parting = smooth(0.07, 0.0, Math.min(bf, 1 - bf)) * (0.5 + 0.5 * fbm(i / 30, bi, 17, 315, 2));
    const g = fbm(i / 40, j / 40, 13, 305, 5), fine = fbm(i / 6, j / 6, 85, 307, 2), tone = hash2(bi, Math.floor(jt[2] * 97), 309);
    const k = (0.5 + g * 0.5 + fine * 0.14 + tone * 0.1) * (1 - joint * 0.22) * (1 - parting * 0.3);
    o[0] = 122 * k; o[1] = 116 * k; o[2] = 108 * k;
    o[3] = g * 0.9 + fine * 0.2 + (0.5 - Math.abs(bf - 0.5)) * 0.35 - joint * 0.18 - parting * 0.2;
  }, 6),
  // the ground's small relief: clods, pebbles, tufts; 512 px = 2 m (normal map only)
  turf: () => paint('turf', 512, (i, j, o) => {
    const g = fbm(i / 16, j / 16, 32, 111, 4), c = cells(i / 10, j / 10, 51, 113, 1), peb = smooth(0.25, 0.12, c[0]) * (hash2(c[2], 0, 115) > 0.7 ? 1 : 0);
    o[0] = o[1] = o[2] = 128; o[3] = g * 0.7 + peb * 0.5 + vnoise(i / 2, j / 2, 256, 117) * 0.12;
  }, 3),
  // end grain: growth rings
  endgrain: () => paint('endgrain', 128, (i, j, o) => {
    const dx = i - 64, dy = j - 64, r = Math.hypot(dx, dy) + vnoise(i / 10, j / 10, 13, 121) * 4, ring = Math.sin(r * 0.9) * 0.5 + 0.5, bark = r > 58 ? 1 : 0, crack = Math.abs(Math.atan2(dy, dx) - 0.7) < 0.03 && r < 50 ? 1 : 0;
    const k = bark ? 0.35 : (0.7 + ring * 0.2) * (1 - crack * 0.5) * (0.85 + (64 - r) / 64 * 0.2);
    o[0] = (bark ? 90 : 190) * k; o[1] = (bark ? 70 : 150) * k; o[2] = (bark ? 50 : 102) * k; o[3] = ring * 0.4 + (crack ? 0 : 0.4);
  }, 1.5),
  // bark for logs: furrows along v
  bark: () => paint('bark', 256, (i, j, o) => {
    const f = fbm(i / 6, j / 48, 43, 131, 4), r = Math.abs(f - 0.5) * 2, k = 0.3 + r * 0.8;
    o[0] = 92 * k + 10; o[1] = 72 * k + 8; o[2] = 52 * k + 6; o[3] = r;
  }, 3),
  // iron, worn
  iron: () => paint('iron', 128, (i, j, o) => {
    const g = fbm(i / 16, j / 16, 8, 141, 4), rust = smooth(0.62, 0.78, fbm(i / 24, j / 24, 5, 143, 3)), k = 0.6 + g * 0.5;
    o[0] = lerp(80 * k, 120 * k, rust); o[1] = lerp(78 * k, 70 * k, rust); o[2] = lerp(76 * k, 48 * k, rust); o[3] = g * 0.5 - rust * 0.2;
  }, 1.2),
  // herbs and leaves: a card of leafy sprigs on clear (alpha), for the apothecary's bundles, beds and greenhouse
  leaf: () => {
    if (TEXC.leaf) return TEXC.leaf; const N = 256, c = canvas(N), x = c.getContext('2d'), R = rng(151);
    for (let s = 0; s < 9; s++) {
      const bx = 30 + R() * 196, a = -Math.PI / 2 + (R() - 0.5) * 0.7, L = 140 + R() * 90; x.strokeStyle = 'rgb(70,86,40)'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(bx, N); const ex = bx + Math.cos(a) * L, ey = N + Math.sin(a) * L; x.quadraticCurveTo(bx + (R() - 0.5) * 30, N - L * 0.5, ex, ey); x.stroke();
      for (let k = 0; k < 14; k++) {
        const t = 0.2 + k / 14 * 0.8, px = bx + (ex - bx) * t + (R() - 0.5) * 6, py = N + (ey - N) * t, sd = k % 2 ? 1 : -1, la = a + sd * (0.7 + R() * 0.4), ll = 14 + R() * 12;
        const g = 70 + R() * 60; x.fillStyle = `rgb(${g * 0.75 | 0},${g + 20 | 0},${g * 0.45 | 0})`; x.save(); x.translate(px, py); x.rotate(la); x.beginPath(); x.ellipse(ll * 0.5, 0, ll * 0.5, 4 + R() * 2, 0, 0, 6.283); x.fill(); x.restore();
      }
    }
    return (TEXC.leaf = { c, n: null });
  }
};

// small pictures drawn with the 2D canvas: a building's mark (the signs), the spines of books, the leaded panes of a lit window
function markCanvas(id, bg) {
  const k = 'mark:' + id + ':' + (bg || ''); if (TEXC[k]) return TEXC[k].c;
  const N = 256, c = canvas(N), x = c.getContext('2d');
  // a weathered board
  const b = PAINT.planks().c; x.drawImage(b, 0, 0, 256, 256, 0, 0, N, N); x.fillStyle = bg || 'rgba(60,36,20,0.35)'; x.fillRect(0, 0, N, N);
  x.strokeStyle = 'rgba(20,12,6,0.9)'; x.lineWidth = 10; x.strokeRect(5, 5, N - 10, N - 10);
  x.fillStyle = '#e8d6a8'; x.strokeStyle = '#e8d6a8'; x.lineWidth = 12; { const e = x.createRadialGradient(N / 2, N / 2, N * 0.36, N / 2, N / 2, N * 0.5); e.addColorStop(0, 'rgba(52,58,30,0)'); e.addColorStop(1, 'rgba(52,58,30,1)'); x.fillStyle = e; x.fillRect(0, 0, N, N); }   // the edge one colour: the clamped texture streaks no further out
    x.lineCap = 'round'; x.lineJoin = 'round';
  x.save(); x.translate(N / 2, N / 2);
  const P = new Path2D();
  if (id === 'forge') { x.beginPath(); x.moveTo(-80, -30); x.lineTo(70, -30); x.quadraticCurveTo(95, -30, 100, -45); x.lineTo(40, -2); x.lineTo(30, 20); x.lineTo(55, 60); x.lineTo(-55, 60); x.lineTo(-30, 20); x.lineTo(-40, -2); x.closePath(); x.fill(); }
  else if (id === 'tavern') { x.beginPath(); x.rect(-50, -55, 80, 115); x.fill(); x.lineWidth = 14; x.beginPath(); x.arc(30, 2, 34, -Math.PI / 2, Math.PI / 2); x.stroke(); x.fillStyle = '#6a4424'; x.fillRect(-38, -40, 10, 85); x.fillRect(-12, -40, 10, 85); x.fillStyle = '#f4ecd8'; x.beginPath(); x.ellipse(-10, -60, 50, 16, 0, 0, 6.283); x.fill(); }
  else if (id === 'library') { x.beginPath(); x.moveTo(0, -40); x.quadraticCurveTo(-50, -60, -95, -45); x.lineTo(-95, 55); x.quadraticCurveTo(-50, 40, 0, 60); x.quadraticCurveTo(50, 40, 95, 55); x.lineTo(95, -45); x.quadraticCurveTo(50, -60, 0, -40); x.fill(); x.strokeStyle = '#3a2412'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, -40); x.lineTo(0, 60); x.stroke(); for (let r = -20; r < 40; r += 18) { x.beginPath(); x.moveTo(-75, r); x.lineTo(-18, r + 4); x.moveTo(18, r + 4); x.lineTo(75, r); x.stroke(); } }
  else if (id === 'shrine') { x.beginPath(); x.arc(0, -20, 38, 0, 6.283); x.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(Math.cos(a) * 52, -20 + Math.sin(a) * 52); x.lineTo(Math.cos(a) * 74, -20 + Math.sin(a) * 74); x.stroke(); } x.beginPath(); x.moveTo(-50, 85); x.lineTo(0, 30); x.lineTo(50, 85); x.stroke(); }
  else if (id === 'storehouse') { x.beginPath(); x.rect(-75, -55, 150, 115); x.stroke(); x.beginPath(); x.moveTo(-75, -55); x.lineTo(75, 60); x.moveTo(75, -55); x.lineTo(-75, 60); x.stroke(); }
  else if (id === 'apothecary') { x.beginPath(); x.moveTo(-18, -80); x.lineTo(18, -80); x.lineTo(18, -30); x.quadraticCurveTo(75, -10, 70, 35); x.quadraticCurveTo(60, 85, 0, 85); x.quadraticCurveTo(-60, 85, -70, 35); x.quadraticCurveTo(-75, -10, -18, -30); x.closePath(); x.fill(); x.fillStyle = '#4a7a3a'; x.beginPath(); x.ellipse(0, 40, 52, 30, 0, 0, 6.283); x.fill(); }
  else if (id === 'watchtower') { x.beginPath(); x.moveTo(-34, 85); x.lineTo(-22, -30); x.lineTo(22, -30); x.lineTo(34, 85); x.closePath(); x.fill(); x.beginPath(); x.moveTo(-50, -30); x.lineTo(0, -85); x.lineTo(50, -30); x.closePath(); x.fill(); x.fillStyle = '#e8a040'; x.beginPath(); x.ellipse(0, -96, 12, 18, 0, 0, 6.283); x.fill(); }
  void P; x.restore();
  TEXC[k] = { c }; return c;
}
function booksCanvas() {
  if (TEXC.books) return TEXC.books.c; const W = 256, H = 128, c = canvas(W, H), x = c.getContext('2d'), R = rng(161);
  x.fillStyle = '#1a120c'; x.fillRect(0, 0, W, H);
  for (let row = 0; row < 2; row++) { let px = 2; while (px < W - 4) { const w = 6 + R() * 10, h = 40 + R() * 20, cols = ['#6a1c18', '#2a3a5a', '#3a4a26', '#6a4a20', '#4a2a3a', '#7a5a3a', '#2a2a2a'];
    x.fillStyle = cols[Math.floor(R() * cols.length)]; x.fillRect(px, row * 64 + 62 - h, w, h); x.fillStyle = 'rgba(220,180,90,0.7)'; x.fillRect(px + 1, row * 64 + 62 - h + 6, w - 2, 2); x.fillRect(px + 1, row * 64 + 62 - 10, w - 2, 2);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(px + w - 2, row * 64 + 62 - h, 2, h); px += w + 0.5; } }
  TEXC.books = { c }; return c;
}
function paneCanvas() {
  if (TEXC.pane) return TEXC.pane.c; const N = 128, c = canvas(N), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 70, 4, 64, 64, 90); g.addColorStop(0, '#fff0c0'); g.addColorStop(0.6, '#f0a850'); g.addColorStop(1, '#a05a20'); x.fillStyle = g; x.fillRect(0, 0, N, N);
  x.strokeStyle = '#2a1a0e'; x.lineWidth = 3; for (let i = -N; i < N * 2; i += 26) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + N, N); x.moveTo(i + N, 0); x.lineTo(i, N); x.stroke(); }
  x.fillStyle = 'rgba(40,20,10,0.35)'; x.fillRect(0, 84, N, 44);   // (the sill and a table's shadow inside)
  TEXC.pane = { c }; return c;
}
function bannerCanvas() {
  if (TEXC.banner) return TEXC.banner.c; const W = 128, H = 256, c = canvas(W, H), x = c.getContext('2d');
  const cl = PAINT.cloth().c; x.drawImage(cl, 0, 0, 128, 256); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#8a1e18'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over';
  x.strokeStyle = '#d8a840'; x.lineWidth = 5; x.strokeRect(10, 10, W - 20, H - 46);
  x.fillStyle = '#d8a840'; x.beginPath(); x.moveTo(64, 50); x.lineTo(92, 120); x.lineTo(64, 104); x.lineTo(36, 120); x.closePath(); x.fill(); x.fillRect(60, 110, 8, 70); x.beginPath(); x.arc(64, 146, 20, Math.PI, 0); x.lineWidth = 6; x.stroke();
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(0, H); x.lineTo(W / 2, H - 30); x.lineTo(W, H); x.closePath(); x.fill(); x.globalCompositeOperation = 'source-over';
  TEXC.banner = { c }; return c;
}
function softCanvas() {
  if (TEXC.soft) return TEXC.soft.c; const N = 64, c = canvas(N), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N); TEXC.soft = { c }; return c;
}
function puffCanvas() {
  if (TEXC.puff) return TEXC.puff.c; const N = 128, c = canvas(N), x = c.getContext('2d'), im = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.hypot(i - 64, j - 64) / 64, n = fbm(i / 18, j / 18, 8, 171, 4), a = clamp((1 - r * r) * (0.4 + n * 0.9) - 0.15, 0, 1), q = (j * N + i) * 4;
    im.data[q] = im.data[q + 1] = im.data[q + 2] = 255; im.data[q + 3] = a * 255; }
  x.putImageData(im, 0, 0); TEXC.puff = { c }; return c;
}
function ringCanvas() {
  if (TEXC.ring) return TEXC.ring.c; const N = 256, c = canvas(N), x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 60, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.18)'); g.addColorStop(0.86, 'rgba(255,255,255,1)'); g.addColorStop(0.93, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N); TEXC.ring = { c }; return c;
}
function aoCanvas() {
  if (TEXC.ao) return TEXC.ao.c; const N = 128, c = canvas(N), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 20, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(0.55, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N); TEXC.ao = { c }; return c;
}

// ------------------------------------------------------------------ geometry: a box with rounded edges (one segment each: 108 triangles), cached as a
// pattern (never drawn: every use is a transformed copy merged into a building)
const RB = {};
function rboxGeo(T, w, h, d, r) {
  r = Math.max(0.002, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)); const key = w.toFixed(4) + '|' + h.toFixed(4) + '|' + d.toFixed(4) + '|' + r.toFixed(4); if (RB[key]) return RB[key];
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), P = g.attributes.position.array, N = g.attributes.normal.array, H = [w / 2, h / 2, d / 2], v = [0, 0, 0], q = [0, 0, 0], o = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) {
    for (let a = 0; a < 3; a++) { const k = Math.round((P[i + a] + 0.5) * 3); v[a] = k === 0 ? -H[a] : k === 1 ? -H[a] + r : k === 2 ? H[a] - r : H[a]; q[a] = clamp(v[a], -(H[a] - r), H[a] - r); o[a] = v[a] - q[a]; }
    const L = Math.hypot(o[0], o[1], o[2]) || 1; for (let a = 0; a < 3; a++) { P[i + a] = q[a] + o[a] / L * r; N[i + a] = o[a] / L; }
  }
  const keys = Object.keys(RB); if (keys.length > 600) for (const k of keys.slice(0, 200)) { RB[k].dispose(); delete RB[k]; }
  return (RB[key] = g);
}
// a lathe (profile [[r, y]...]) with its uv u around (metres), v up (metres)
function latheGeo(T, pts, seg) { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg || 16); return g; }
// a rope or a cable along points, sagging: TubeGeometry along a Catmull-Rom curve
function sagPts(T, a, b, sag, n) { const out = []; n = n || 8; for (let i = 0; i <= n; i++) { const t = i / n; out.push(new T.Vector3(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t))); } return out; }

// ------------------------------------------------------------------ the builder: pieces in a building's own frame, merged by material at the end
// Every merged geometry carries aRev (pivot xyz, w): w = 0 a finished piece; w = 1 + order (0..1) a piece of a building rising under construction -
// the vertex shader grows it out of its pivot as the camp's uRev passes its order.
function Builder(T) {
  const pieces = [], dyn = [], fx = { fires: [], glows: [], smoke: [], embers: [], lights: [], banners: [], hammer: null }, stack = [new T.Matrix4()];
  const mA = new T.Matrix4(), qA = new T.Quaternion(), eA = new T.Euler(), vA = new T.Vector3(), vB = new T.Vector3(), sA = new T.Vector3(), nm = new T.Matrix3();
  const top = () => stack[stack.length - 1];
  function mtx(p, r, s) { eA.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0); qA.setFromEuler(eA); vA.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0); if (typeof s === 'number') sA.setScalar(s); else sA.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1); return mA.compose(vA, qA, sA); }
  const B = {
    T, pieces, dyn, fx,
    push(x, y, z, ry, s) { stack.push(top().clone().multiply(mtx([x, y, z], [0, ry || 0, 0], s || 1).clone())); return B; },
    pop() { if (stack.length > 1) stack.pop(); return B; },
    // where a local point of the current frame lies in the building's frame
    pt(x, y, z) { return new T.Vector3(x, y, z).applyMatrix4(top()); },
    // add a geometry (owned: it is transformed in place); o { p, r, s, uv: 'auto' | 'keep' | 'xz' | 'xy' | 'zy' (local axes), us: uv scale [u, v] for 'keep' }
    add(geo, mat, o) {
      o = o || {};
      if (geo.index === null) { const n = geo.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new T.BufferAttribute(ix, 1)); }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const tile = (mat.userData && mat.userData.tile) || 1, mode = o.uv || 'auto';
      let long = 0;
      if (mode === 'auto') { geo.computeBoundingBox(); const bb = geo.boundingBox, sz = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z]; long = sz[0] >= sz[1] && sz[0] >= sz[2] ? 0 : sz[1] >= sz[2] ? 1 : 2; }
      if (mode.length === 2 && 'xyz'.includes(mode[0]) && 'xyz'.includes(mode[1])) {
        const P = geo.attributes.position, uv = new Float32Array(P.count * 2), a = 'xyz'.indexOf(mode[0]), b = 'xyz'.indexOf(mode[1]);
        for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getComponent(i, a) / tile; uv[i * 2 + 1] = P.getComponent(i, b) / tile * (o.flipV ? -1 : 1); }
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      } else if (mode === 'keep' && o.us) { const U = geo.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * o.us[0], U.getY(i) * o.us[1]); }
      const M = top().clone().multiply(mtx(o.p, o.r, o.s));
      geo.applyMatrix4(M);
      if (mode === 'auto') {
        const L = new T.Vector3(long === 0 ? 1 : 0, long === 1 ? 1 : 0, long === 2 ? 1 : 0).transformDirection(M), P = geo.attributes.position, N = geo.attributes.normal, uv = new Float32Array(P.count * 2), la = [Math.abs(L.x), Math.abs(L.y), Math.abs(L.z)];
        for (let i = 0; i < P.count; i++) {
          const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i)), d = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
          let ua = d === 0 ? 2 : 0, va = d === 1 ? 2 : 1; if (la[va] > la[ua]) { const t = ua; ua = va; va = t; }
          uv[i * 2] = P.getComponent(i, ua) / tile; uv[i * 2 + 1] = P.getComponent(i, va) / tile;
        }
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      }
      if (!geo.attributes.uv) geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') geo.deleteAttribute(k);
      pieces.push({ geo, mat, grp: o.grp === undefined ? null : o.grp });
      return B;
    },
    // a box (centre x, y, z), rounded edges r: o { r, rot:[rx, ry, rz], uv }
    box(w, h, d, mat, x, y, z, o) { o = o || {}; const r = o.r !== undefined ? o.r : Math.min(0.025, Math.min(w, h, d) * 0.18); return B.add(rboxGeo(T, w, h, d, r).clone(), mat, { p: [x, y, z], r: o.rot, uv: o.uv, flipV: o.flipV, grp: o.grp }); },
    // a cylinder (centre x, y, z): o { seg, rot, open }
    cyl(r0, r1, h, mat, x, y, z, o) { o = o || {}; return B.add(new T.CylinderGeometry(r1, r0, h, o.seg || 12, o.hs || 1, !!o.open), mat, { p: [x, y, z], r: o.rot, uv: o.uv || 'keep', us: [Math.PI * (r0 + r1) / ((mat.userData && mat.userData.tile) || 1), h / ((mat.userData && mat.userData.tile) || 1)] }); },
    // a squared timber (s x s, or [w, d]) from a to b, its edges rounded
    beam(a, b, s, mat, o) {
      o = o || {}; const A = new T.Vector3(a[0], a[1], a[2]), Bv = new T.Vector3(b[0], b[1], b[2]), d = Bv.clone().sub(A), L = d.length(); if (L < 1e-4) return B;
      const sw = Array.isArray(s) ? s[0] : s, sd = Array.isArray(s) ? s[1] : s, g = rboxGeo(T, sw, L, sd, o.r !== undefined ? o.r : Math.min(0.02, Math.min(sw, sd) * 0.2)).clone();
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); if (o.roll) q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), o.roll));
      const e = new T.Euler().setFromQuaternion(q); const mid = A.clone().add(Bv).multiplyScalar(0.5);
      return B.add(g, mat, { p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], grp: o.grp });
    },
    // a round pole or log from a to b, radius r (r1 at b), bark or timber
    pole(a, b, r, mat, o) {
      o = o || {}; const A = new T.Vector3(a[0], a[1], a[2]), Bv = new T.Vector3(b[0], b[1], b[2]), d = Bv.clone().sub(A), L = d.length(); if (L < 1e-4) return B;
      const r1 = o.r1 !== undefined ? o.r1 : r, g = new T.CylinderGeometry(r1, r, L, o.seg || 10, 1, !!o.open), tile = (mat.userData && mat.userData.tile) || 1;
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), e = new T.Euler().setFromQuaternion(q), mid = A.clone().add(Bv).multiplyScalar(0.5);
      B.add(g, mat, { p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], uv: 'keep', us: [Math.PI * 2 * r / tile, L / tile], grp: o.grp });
      if (o.ends) { for (const [P, rr, sg] of [[A, r, -1], [Bv, r1, 1]]) { const c = new T.CircleGeometry(rr * 0.98, o.seg || 10); c.rotateX(-Math.PI / 2 * sg); c.translate(0, sg * L / 2 * 0 , 0);
        const cq = q.clone(), ce = new T.Euler().setFromQuaternion(cq), off = d.clone().multiplyScalar(sg * 0.002); B.add(c, o.ends, { p: [P.x + off.x, P.y + off.y, P.z + off.z], r: [ce.x, ce.y, ce.z], uv: 'keep', us: [1, 1] }); } }
      return B;
    },
    lathe(pts, mat, x, y, z, o) { o = o || {}; const g = latheGeo(T, pts, o.seg || 16), tile = (mat.userData && mat.userData.tile) || 1, R = pts.reduce((m, p) => Math.max(m, p[0]), 0), H = pts[pts.length - 1][1] - pts[0][1];
      return B.add(g, mat, { p: [x, y, z], r: o.rot, s: o.s, uv: 'keep', us: [Math.PI * 2 * R / tile, Math.max(0.1, H) / tile], grp: o.grp }); },
    // a dynamic object (not merged): it shows once the rising building reaches it
    obj(o3, x, y, z, ry, s) { o3.position.set(x || 0, y || 0, z || 0); if (ry) o3.rotation.y = ry; if (s) o3.scale.setScalar(s); const w = new T.Group(); w.applyMatrix4(top()); w.add(o3); dyn.push(w); return o3; },
    // effects anchored in the building: a flame, a glow, a smoke source, a light, embers
    fire(x, y, z, w, h, k) { fx.fires.push({ p: B.pt(x, y, z), w, h, k: k || 1 }); return B; },
    glow(x, y, z, s, col, k) { fx.glows.push({ p: B.pt(x, y, z), s, col: col || 0xffa850, k: k || 1 }); return B; },
    smoke(x, y, z, rate, o) { fx.smoke.push(Object.assign({ p: B.pt(x, y, z), rate: rate || 1, size: 1, col: [0.36, 0.34, 0.33], warm: 0.4 }, o || {})); return B; },
    embers(x, y, z, rate, spread) { fx.embers.push({ p: B.pt(x, y, z), rate: rate || 1, spread: spread || 0.3 }); return B; },
    light(x, y, z, col, k, dist, pri, flick) { fx.lights.push({ p: B.pt(x, y, z), col: col || 0xff9040, k: k || 1, dist: dist || 10, pri: pri || 1, flick: flick === undefined ? 0.15 : flick }); return B; }
  };
  return B;
}
// merge the builder's pieces by material: -> { meshes:[Mesh], bounds: Box3 }; rev: give every piece its order (it rises with uRev)
function mergePieces(T, pieces, rev, seed) {
  const R = rng(seed || 7), by = new Map(), box = new T.Box3(), pb = new T.Box3();
  for (const p of pieces) { p.geo.computeBoundingBox(); pb.copy(p.geo.boundingBox); box.union(pb); p.y0 = pb.min.y; p.cx = (pb.min.x + pb.max.x) / 2; p.cz = (pb.min.z + pb.max.z) / 2; p.key = p.y0 + R() * 0.25 + (p.grp !== null ? 0 : 0); }
  if (rev) { const s = pieces.slice().sort((a, b) => a.key - b.key); s.forEach((p, i) => { p.order = i / Math.max(1, s.length); }); }
  for (const p of pieces) { if (!by.has(p.mat)) by.set(p.mat, []); by.get(p.mat).push(p); }
  const meshes = [];
  for (const [mat, list] of by) {
    let nv = 0, ni = 0; for (const p of list) { nv += p.geo.attributes.position.count; ni += p.geo.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), A = new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const hasC = list.some(p => p.geo.attributes.color), Cl = hasC ? new Float32Array(nv * 3).fill(1) : null;
    let v = 0, i = 0;
    for (const p of list) {
      const g = p.geo, n = g.attributes.position.count;
      P.set(g.attributes.position.array.subarray(0, n * 3), v * 3); N.set(g.attributes.normal.array.subarray(0, n * 3), v * 3); U.set(g.attributes.uv.array.subarray(0, n * 2), v * 2);
      if (Cl && g.attributes.color && g.attributes.color.itemSize === 3) Cl.set(g.attributes.color.array.subarray(0, n * 3), v * 3);
      const w = rev ? 1 + p.order : 0; for (let k = 0; k < n; k++) { A[(v + k) * 4] = p.cx; A[(v + k) * 4 + 1] = p.y0; A[(v + k) * 4 + 2] = p.cz; A[(v + k) * 4 + 3] = w; }
      const ix = g.index.array; for (let k = 0; k < ix.length; k++) I[i + k] = ix[k] + v; i += ix.length; v += n; g.dispose();
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(N, 3)); geo.setAttribute('uv', new T.BufferAttribute(U, 2));
    if (Cl) geo.setAttribute('color', new T.BufferAttribute(Cl, 3));
    geo.setAttribute('aRev', new T.BufferAttribute(A, 4)); geo.setIndex(new T.BufferAttribute(I, 1)); geo.computeBoundingSphere();
    const me = new T.Mesh(geo, mat); me.castShadow = mat.userData.cast !== false; me.receiveShadow = mat.userData.receive !== false; me.name = 'camp:' + (mat.name || 'part'); meshes.push(me);
  }
  pieces.length = 0;
  return { meshes, bounds: box };
}

// ------------------------------------------------------------------ materials (one set a camp; every one is freed with it)
const REV_VS_PARS = 'attribute vec4 aRev;\nuniform float uRev;\n';
const REV_VS = '#include <begin_vertex>\nif (aRev.w > 0.5) { float rk = clamp((uRev - (aRev.w - 1.0)) / 0.06, 0.0, 1.0); rk = rk * rk * (3.0 - 2.0 * rk); transformed = aRev.xyz + (transformed - aRev.xyz) * rk; }\n';
function makeMaterials(T, C) {
  const own = C.own, M = {}, TX = {};
  const tex = (key, srgb) => {
    const k = key + (srgb ? ':c' : ':n'); if (TX[k]) return TX[k];
    const P = PAINT[key](), t = new T.CanvasTexture(srgb ? P.c : P.n); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = C.aniso; if (srgb) t.colorSpace = T.SRGBColorSpace;
    own.tex.add(t); return (TX[k] = t);
  };
  const ctex = (c, srgb, clampIt) => { const t = new T.CanvasTexture(c); if (!clampIt) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = C.aniso; if (srgb) t.colorSpace = T.SRGBColorSpace; own.tex.add(t); return t; };
  const patch = (m) => { m.onBeforeCompile = (sh) => { sh.uniforms.uRev = C.REV; sh.vertexShader = REV_VS_PARS + sh.vertexShader.replace('#include <begin_vertex>', REV_VS); }; m.customProgramCacheKey = () => 'camp-rev1'; return m; };
  const std = (name, o, tile, ud) => { const m = patch(new T.MeshStandardMaterial(o)); m.name = name; m.userData.tile = tile || 1; if (ud) Object.assign(m.userData, ud); own.mat.add(m); M[name] = m; return m; };
  const col = (h) => new T.Color(h);
  const ns = (k) => new T.Vector2(k, k);
  std('timber', { map: tex('wood', 1), normalMap: tex('wood'), normalScale: ns(0.9), color: col(0x8e7c6a), roughness: 0.84 }, 1.0);
  std('timberDark', { map: tex('wood', 1), normalMap: tex('wood'), normalScale: ns(0.9), color: col(0x5c4c40), roughness: 0.86 }, 1.0);
  std('fresh', { map: tex('wood', 1), normalMap: tex('wood'), normalScale: ns(0.7), color: col(0xe8d8c0), roughness: 0.8 }, 1.0);
  std('planks', { map: tex('planks', 1), normalMap: tex('planks'), normalScale: ns(1), color: col(0xa08a78), roughness: 0.85 }, 2.0);
  std('planksDark', { map: tex('planks', 1), normalMap: tex('planks'), normalScale: ns(1), color: col(0x6e5e52), roughness: 0.88 }, 2.0);
  std('plaster', { map: tex('plaster', 1), normalMap: tex('plaster'), normalScale: ns(0.6), color: col(0xe0d6c8), roughness: 0.92 }, 2.0);
  std('ashlar', { map: tex('ashlar', 1), normalMap: tex('ashlar'), normalScale: ns(1.1), color: col(0xc4bcb0), roughness: 0.9 }, 2.0);
  std('ashlarDark', { map: tex('ashlar', 1), normalMap: tex('ashlar'), normalScale: ns(1.1), color: col(0x8a8680), roughness: 0.92 }, 2.0);
  std('field', { map: tex('field', 1), normalMap: tex('field'), normalScale: ns(1.2), color: col(0xb8b0a4), roughness: 0.93 }, 2.0);
  std('shingle', { map: tex('shingle', 1), normalMap: tex('shingle'), normalScale: ns(1.1), color: col(0xb4a492), roughness: 0.9, side: T.DoubleSide }, 2.0);
  std('thatch', { map: tex('thatch', 1), normalMap: tex('thatch'), normalScale: ns(1.2), color: col(0xa89a80), roughness: 0.96, side: T.DoubleSide }, 1.0);
  std('slate', { map: tex('slate', 1), normalMap: tex('slate'), normalScale: ns(1), color: col(0x9aa0ac), roughness: 0.62, metalness: 0.05, side: T.DoubleSide }, 2.0);
  std('canvas', { map: tex('cloth', 1), normalMap: tex('cloth'), normalScale: ns(0.5), color: col(0x9c9078), roughness: 0.95, side: T.DoubleSide }, 1.0);
  std('tarp', { map: tex('cloth', 1), normalMap: tex('cloth'), normalScale: ns(0.5), color: col(0x7a7458), roughness: 0.8, side: T.DoubleSide }, 1.0);
  std('burlap', { map: tex('cloth', 1), normalMap: tex('cloth'), normalScale: ns(1.2), color: col(0xa88c64), roughness: 1 }, 0.5);
  std('clothRed', { map: tex('cloth', 1), normalMap: tex('cloth'), normalScale: ns(0.5), color: col(0x9a2c22), roughness: 0.9, side: T.DoubleSide }, 1.0);
  std('clothBlue', { map: tex('cloth', 1), normalMap: tex('cloth'), normalScale: ns(0.5), color: col(0x34487a), roughness: 0.9, side: T.DoubleSide }, 1.0);
  std('clothGreen', { map: tex('cloth', 1), normalMap: tex('cloth'), normalScale: ns(0.5), color: col(0x4a6a3a), roughness: 0.9, side: T.DoubleSide }, 1.0);
  std('rope', { map: tex('bark', 1), color: col(0xb09670), roughness: 1 }, 0.3, { cast: true });
  std('iron', { map: tex('iron', 1), normalMap: tex('iron'), color: col(0x7a7672), roughness: 0.48, metalness: 0.65 }, 0.5);
  std('brass', { color: col(0xc09848), roughness: 0.32, metalness: 0.85 }, 1);
  std('gold', { color: col(0xe0b040), roughness: 0.25, metalness: 0.9, emissive: col(0x3a2400) }, 1);
  std('window', { color: col(0x1a120a), emissive: col(0xffa648), emissiveMap: ctex(paneCanvas(), true), emissiveIntensity: 1.5, roughness: 0.25 }, 0.5, { cast: false });
  std('coal', { color: col(0x1a1612), emissive: col(0xff4a10), emissiveIntensity: 0.9, roughness: 0.9, flatShading: true }, 1, { cast: false });
  std('ember', { color: col(0x2a0c04), emissive: col(0xff6a20), emissiveIntensity: 2.2, roughness: 0.6 }, 1, { cast: false });
  std('dark', { color: col(0x0c0907), roughness: 1 }, 1, { cast: false });
  std('rock', { map: tex('rock', 1), normalMap: tex('rock'), normalScale: ns(1.3), color: col(0xa8a298), roughness: 0.95 }, 2.0);
  std('soil', { map: tex('field', 1), normalMap: tex('turf'), normalScale: ns(1.5), color: col(0x3e2e22), roughness: 1 }, 1.0);
  std('bark', { map: tex('bark', 1), normalMap: tex('bark'), normalScale: ns(1.3), color: col(0x9a8a7a), roughness: 0.95 }, 1.0);
  std('endgrain', { map: ctex(PAINT.endgrain().c, true), normalMap: ctex(PAINT.endgrain().n), color: col(0xc8b090), roughness: 0.9 }, 1.0);
  std('wax', { color: col(0xe8dcc0), roughness: 0.55 }, 1);
  std('hay', { map: tex('thatch', 1), normalMap: tex('thatch'), color: col(0xd8c080), roughness: 1 }, 0.6);
  std('leaf', { map: ctex(PAINT.leaf().c, true), alphaTest: 0.45, side: T.DoubleSide, color: col(0xa0b088), roughness: 0.8 }, 1, { cast: false });
  std('leafDry', { map: ctex(PAINT.leaf().c, true), alphaTest: 0.45, side: T.DoubleSide, color: col(0xc0a070), roughness: 0.9 }, 1, { cast: false });
  std('books', { map: ctex(booksCanvas(), true), color: col(0xffffff), roughness: 0.8 }, 1);
  std('glass', { color: col(0x9ab8b0), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1 }, 1, { cast: false, receive: false });
  std('bottleR', { color: col(0x6a1010), emissive: col(0xc02010), emissiveIntensity: 0.6, roughness: 0.15 }, 1, { cast: false });
  std('bottleG', { color: col(0x10501a), emissive: col(0x30c040), emissiveIntensity: 0.6, roughness: 0.15 }, 1, { cast: false });
  std('bottleB', { color: col(0x101a5a), emissive: col(0x3050e0), emissiveIntensity: 0.7, roughness: 0.15 }, 1, { cast: false });
  std('bottleA', { color: col(0x5a3a08), emissive: col(0xd08a20), emissiveIntensity: 0.6, roughness: 0.15 }, 1, { cast: false });
  std('brew', { color: col(0x1a3a12), emissive: col(0x5ad040), emissiveIntensity: 0.9, roughness: 0.1 }, 1, { cast: false });
  std('water', { color: col(0x161c1e), roughness: 0.05, metalness: 0.3 }, 1, { cast: false });
  std('pot', { map: tex('iron', 1), color: col(0x3a3836), roughness: 0.6, metalness: 0.5 }, 0.5);
  std('clay', { map: tex('plaster', 1), color: col(0xa8603a), roughness: 0.8 }, 1);
  std('flowers', { map: ctex(PAINT.leaf().c, true), alphaTest: 0.45, side: T.DoubleSide, color: col(0xd8a050), roughness: 0.8 }, 1, { cast: false });
  for (const id of IDS) std('sign_' + id, { map: ctex(markCanvas(id), true, true), roughness: 0.85 }, 1);
  // a banner: its cloth moves in the vertex shader (uWave: the clock; the hanging edge at local x = 0 stays put)
  const bm = new T.MeshStandardMaterial({ map: ctex(bannerCanvas(), true, true), side: T.DoubleSide, roughness: 0.85, alphaTest: 0.5 });
  bm.onBeforeCompile = (sh) => { sh.uniforms.uWave = C.WAVE; sh.vertexShader = 'uniform float uWave;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nfloat bw = 1.0 - uv.y; float ba = bw * bw * 0.7 + bw * 0.35; transformed.z += sin(uWave * 2.3 - uv.y * 5.0 + uv.x * 2.0) * 0.09 * ba + sin(uWave * 3.7 - uv.y * 9.0) * 0.03 * ba; transformed.x += sin(uWave * 1.3 - uv.y * 3.0) * 0.05 * ba;'); };
  bm.customProgramCacheKey = () => 'camp-banner1'; bm.name = 'banner'; own.mat.add(bm); M.banner = bm;
  Object.defineProperty(M, 'patch', { value: patch, enumerable: false });
  return M;
}

// ------------------------------------------------------------------ flames and glows: one instanced draw for every fire and halo in the camp
const FIRE_VS = `
attribute vec3 iP; attribute vec4 iS; attribute vec4 iC;
varying vec2 vUv; varying float vSeed, vKind; varying vec4 vC;
void main() {
  vUv = uv; vSeed = iS.z; vKind = iS.w; vC = iC;
  vec4 mv = modelViewMatrix * vec4(iP, 1.0);
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  if (iS.w < 0.5) { vec3 rt = normalize(cross(up, vec3(0.0, 0.0, 1.0))); mv.xyz += rt * position.x * iS.x + up * position.y * iS.y; mv.xyz += normalize(-mv.xyz) * min(0.35, iS.x * 0.6); }
  else { mv.xy += vec2(position.x, position.y - 0.5) * iS.x; mv.xyz += normalize(-mv.xyz) * 0.2; }
  gl_Position = projectionMatrix * mv;
}`;
const FIRE_FS = `
uniform float uT;
varying vec2 vUv; varying float vSeed, vKind; varying vec4 vC;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  if (vKind < 0.5) {
    vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y); float t = uT + vSeed * 10.0;
    float n1 = vn(vec2(p.x * 3.0 + vSeed * 7.0, p.y * 3.5 - t * 2.4)), n2 = vn(vec2(p.x * 7.0 - vSeed * 3.0, p.y * 7.0 - t * 4.3)), n = n1 * 0.62 + n2 * 0.38;
    float x = p.x + (n - 0.5) * 0.7 * p.y + sin(t * 3.1 + p.y * 4.0) * 0.06 * p.y;
    float w = mix(0.78, 0.04, pow(p.y, 0.75));
    float body = 1.0 - smoothstep(w * 0.45, w, abs(x));
    float tip = 1.0 - smoothstep(0.3 + n * 0.5, 0.98, p.y);
    float f = body * tip * smoothstep(0.0, 0.08, p.y);
    float heat = f * (1.15 - p.y) * (0.7 + n * 0.5);
    vec3 c = mix(vec3(0.6, 0.08, 0.01), vec3(1.0, 0.45, 0.08), smoothstep(0.08, 0.45, heat));
    c = mix(c, vec3(1.0, 0.86, 0.55), smoothstep(0.5, 0.95, heat));
    gl_FragColor = vec4(c * f * vC.a * 1.5, 1.0);
  } else {
    float d = length(vUv - 0.5) * 2.0; float g = max(0.0, 1.0 - d); g = g * g * (0.7 + 0.3 * g);
    float fl = 0.88 + 0.12 * sin(uT * 7.0 + vSeed * 40.0) * sin(uT * 3.3 + vSeed * 11.0);
    gl_FragColor = vec4(vC.rgb * g * vC.a * fl, 1.0);
  }
}`;
function FireBatch(T, C) {
  const MAX = 96, base = new T.PlaneGeometry(1, 1); base.translate(0, 0.5, 0);
  const g = new T.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const P = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), S = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), Cc = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  g.setAttribute('iP', P); g.setAttribute('iS', S); g.setAttribute('iC', Cc); g.instanceCount = 0;
  const m = new T.ShaderMaterial({ uniforms: { uT: C.FT }, vertexShader: FIRE_VS, fragmentShader: FIRE_FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'camp:fires';
  const list = [], col = new T.Color();
  return {
    mesh,
    // items: [{ p: Vector3 (world), kind 0 flame | 1 glow, w, h, s, col, k, seed }]; ref: the same objects may be dimmed later via .k
    set(items) {
      list.length = 0; for (const it of items) if (list.length < MAX) list.push(it);
      list.forEach((it, i) => { P.setXYZ(i, it.p.x, it.p.y, it.p.z); col.set(it.col || 0xffa850);
        if (it.kind) S.setXYZW(i, it.s, it.s, it.seed || i * 0.37, 1); else S.setXYZW(i, it.w, it.h, it.seed || i * 0.37, 0); Cc.setXYZW(i, col.r, col.g, col.b, it.k); });
      g.instanceCount = list.length; P.needsUpdate = S.needsUpdate = Cc.needsUpdate = true;
    },
    // brightness of each (called each frame when some change: e.g. a building rising)
    refresh() { list.forEach((it, i) => Cc.setW(i, it.k * (it.vis === false ? 0 : 1))); Cc.needsUpdate = true; },
    get count() { return list.length; },
    dispose() { base.dispose(); g.dispose(); m.dispose(); }
  };
}

// ------------------------------------------------------------------ particles: smoke and dust (soft puffs) or embers (additive sparks), simulated here
const PART_VS = `
attribute vec4 aC; attribute vec2 aS; uniform float uPx;
varying vec4 vC; varying float vR;
#include <fog_pars_vertex>
void main() { vC = aC; vR = aS.y; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS.x * uPx / max(0.5, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const PART_FS = `
uniform sampler2D uMap; uniform float uAdd;
varying vec4 vC; varying float vR;
#include <fog_pars_fragment>
void main() { vec2 q = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + 0.5;
  float a = texture2D(uMap, q).a * vC.a; if (a < 0.004) discard;
  if (uAdd > 0.5) { gl_FragColor = vec4(vC.rgb * a, 1.0); } else { gl_FragColor = vec4(vC.rgb, a);
#include <fog_fragment>
  } }`;
function Particles(T, C, max, add) {
  const pos = new Float32Array(max * 3), aC = new Float32Array(max * 4), aS = new Float32Array(max * 2), geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); geo.setAttribute('aC', new T.BufferAttribute(aC, 4).setUsage(T.DynamicDrawUsage)); geo.setAttribute('aS', new T.BufferAttribute(aS, 2).setUsage(T.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const tex = new T.CanvasTexture(add ? softCanvas() : puffCanvas()); C.own.tex.add(tex);
  const m = new T.ShaderMaterial({ uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uMap: { value: null }, uPx: { value: 600 }, uAdd: { value: add ? 1 : 0 } }]), vertexShader: PART_VS, fragmentShader: PART_FS,
    transparent: true, depthWrite: false, fog: !add, blending: add ? T.AdditiveBlending : T.NormalBlending });
  m.uniforms.uMap.value = tex;
  const pts = new T.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = add ? 6 : 4; pts.name = add ? 'camp:embers' : 'camp:smoke';
  const P = []; // live: { x,y,z, vx,vy,vz, age, life, s0, s1, r, vr, c:[r,g,b], a, warm, drag, rise }
  const S = {
    pts, mat: m, cap: max,
    get live() { return P.length; },
    spawn(o) { if (P.length >= S.cap) return null; P.push(o); return o; },
    clear() { P.length = 0; geo.setDrawRange(0, 0); },
    update(dt, wind) {
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.age += dt; if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
        const dr = Math.exp(-(p.drag || 0.4) * dt); p.vx = p.vx * dr + wind * (p.wk === undefined ? 1 : p.wk) * dt; p.vz *= dr; p.vy = p.vy * dr + (p.rise || 0) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += (p.vr || 0) * dt; if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy = Math.abs(p.vy) * 0.2; }
      }
      for (let i = 0; i < P.length; i++) {
        const p = P[i], t = p.age / p.life, fade = Math.min(1, p.age / (p.fin || 0.15)) * (1 - smooth(p.fout === undefined ? 0.55 : p.fout, 1, t));
        pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
        const w = p.warm ? p.warm * (1 - smooth(0, 0.35, t)) : 0;
        aC[n * 4] = p.c[0] + w * 0.5; aC[n * 4 + 1] = p.c[1] + w * 0.22; aC[n * 4 + 2] = p.c[2] + w * 0.05; aC[n * 4 + 3] = p.a * fade * (p.flick ? 0.6 + 0.4 * Math.sin(p.age * 23 + i) : 1);
        aS[n * 2] = lerp(p.s0, p.s1, Math.sqrt(t)); aS[n * 2 + 1] = p.r; n++;
      }
      geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.aC.needsUpdate = geo.attributes.aS.needsUpdate = true;
    },
    dispose() { geo.dispose(); m.dispose(); }
  };
  return S;
}

// ------------------------------------------------------------------ the grass: instanced curved blades swaying in the wind, lit like the rest (Lambert)
function Grass(T, C, A, Bv) {
  const segs = 4, pos = [], idx = [];
  for (let k = 0; k <= segs; k++) { const y = k / segs, w = k === segs ? 0 : Math.pow(1 - y, 0.7) * 0.5; pos.push(-w, y, 0, w, y, 0); if (k < segs) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('iA', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new T.InstancedBufferAttribute(Bv, 4)); g.instanceCount = A.length / 4; g.userData.max = A.length / 4;
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 60);
  const m = new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGT = C.GT;
    sh.vertexShader = 'attribute vec4 iA; attribute vec4 iB; uniform float uGT; varying float vH; varying vec3 vTint;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `float h = position.y; vH = h;
        vec3 p = vec3(position.x * iB.y, h * iB.x, 0.0);
        float bend = iB.w + sin(uGT * 1.6 + iA.x * 0.31 + iA.z * 0.23 + iA.w * 6.0) * 0.16 + sin(uGT * 0.55 + iA.x * 0.08) * 0.1;
        p.z += bend * h * h * iB.x; p.y -= abs(bend) * h * h * iB.x * 0.35;
        float c = cos(iB.z), s = sin(iB.z); p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
        vec3 transformed = p + iA.xyz;
        vTint = mix(vec3(0.13, 0.17, 0.06), vec3(0.2, 0.19, 0.08), fract(iA.w * 7.31)) * mix(0.75, 1.1, fract(iA.w * 3.7));`);
    sh.fragmentShader = 'varying float vH; varying vec3 vTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint * mix(0.32, 1.05, vH);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');   // both faces lit alike (a blade is thin)
  };
  m.customProgramCacheKey = () => 'camp-grass1';
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'camp:grass';
  return { mesh, setFraction(f) { g.instanceCount = Math.floor(g.userData.max * clamp(f, 0, 1)); mesh.visible = g.instanceCount > 0; }, dispose() { g.dispose(); m.dispose(); } };
}

// ------------------------------------------------------------------ the kit: props and parts of buildings, all in the builder's current frame (metres)
// cloth as a grid: fn(u, v) -> [x, y, z] over u, v in 0..1; uv in metres along it
function clothGeo(T, fn, nu, nv) {
  const pos = [], uv = [], idx = [], pts = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pts.push(p); pos.push(p[0], p[1], p[2]); uv.push(0, 0); }
  for (let j = 0; j <= nv; j++) { let acc = 0; for (let i = 0; i <= nu; i++) { if (i) { const a = pts[j * (nu + 1) + i - 1], b = pts[j * (nu + 1) + i]; acc += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); } uv[(j * (nu + 1) + i) * 2] = acc; } }
  for (let i = 0; i <= nu; i++) { let acc = 0; for (let j = 0; j <= nv; j++) { if (j) { const a = pts[(j - 1) * (nu + 1) + i], b = pts[j * (nu + 1) + i]; acc += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); } uv[(j * (nu + 1) + i) * 2 + 1] = acc; } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function rope(B, M, a, b, sag, r) { const T = B.T, pts = sagPts(T, a, b, sag, 10); B.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, r || 0.012, 5, false), M.rope, { uv: 'keep', us: [4, 1] }); }
function crate(B, M, x, y, z, s, ry) {
  const S = 0.62 * (s || 1), t = 0.05 * (s || 1); B.push(x, y, z, ry || 0);
  B.box(S - 0.03, S - 0.03, S - 0.03, M.planks, 0, S / 2, 0, { r: 0.01 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    B.box(t, S, t, M.timber, a * (S / 2 - t / 2), S / 2, b * (S / 2 - t / 2), { r: 0.008 });
    B.box(S, t, t, M.timber, 0, a < 0 ? t / 2 : S - t / 2, b * (S / 2 - t / 2), { r: 0.008 });
    B.box(t, t, S - 2 * t, M.timber, b * (S / 2 - t / 2), a < 0 ? t / 2 : S - t / 2, 0, { r: 0.008 });
  }
  B.pop(); return S;
}
function barrel(B, M, x, y, z, s, o) {
  s = s || 1; o = o || {}; const T = B.T, H = 0.86 * s, pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([(0.26 + Math.sin(t * Math.PI) * 0.055) * s, t * H]); }
  B.lathe(pts, M.planks, x, y, z, { seg: 18 });
  const lid = new T.CircleGeometry(0.262 * s, 18); lid.rotateX(-Math.PI / 2); B.add(lid, o.top || M.endgrain, { p: [x, y + H - 0.025 * s, z], uv: 'keep' });
  for (const t of [0.07, 0.25, 0.75, 0.93]) { const rr = (0.26 + Math.sin(t * Math.PI) * 0.055) * s + 0.006; const tg = new T.TorusGeometry(rr, 0.012 * s, 4, 22); tg.rotateX(Math.PI / 2); B.add(tg, M.iron, { p: [x, y + t * H, z], uv: 'keep' }); }
  return H;
}
function sack(B, M, x, y, z, s, ry, seed) {
  const T = B.T, R = rng(seed || 3); s = s || 1;
  const prof = [[0.001, 0], [0.18, 0.005], [0.26, 0.06], [0.29, 0.2], [0.28, 0.36], [0.22, 0.5], [0.12, 0.58], [0.07, 0.62], [0.09, 0.68], [0.05, 0.73], [0.001, 0.74]];
  const g = latheGeo(T, prof.map(p => [p[0] * s, p[1] * s * 0.95]), 14), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), a = Math.atan2(pz, px), k = 1 + Math.sin(a * 3 + R() * 0.3 + py * 9) * 0.05 + Math.sin(a * 7 + py * 14) * 0.025; P.setXYZ(i, px * k * 1.12, py, pz * k * 0.86); }
  g.computeVertexNormals(); B.add(g, M.burlap, { p: [x, y, z], r: [0, ry || 0, 0], uv: 'keep', us: [2, 1] });
  B.add(new T.TorusGeometry(0.075 * s, 0.014 * s, 5, 12), M.rope, { p: [x, y + 0.6 * s * 0.95, z], r: [Math.PI / 2, 0, 0], uv: 'keep' });
}
function log(B, M, a, b, r) { B.pole(a, b, r, M.bark, { ends: M.endgrain, seg: 12 }); }
function woodpile(B, M, x, z, ry, n, len) {
  B.push(x, 0, z, ry || 0); const R = rng(n * 7 + 1); len = len || 1.1;
  for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) { const r = 0.09 + R() * 0.035, px = (i - (n - row - 1) / 2) * 0.22, py = 0.1 + row * 0.18, dz = (R() - 0.5) * 0.15; log(B, M, [px, py, -len / 2 + dz], [px, py, len / 2 + dz], r); }
  B.pop();
}
function bench(B, M, x, z, len, ry, mat) {
  B.push(x, 0, z, ry || 0); mat = mat || M.planks;
  B.box(len, 0.06, 0.32, mat, 0, 0.44, 0, { r: 0.015 });
  for (const sx of [-1, 1]) { const px = sx * (len / 2 - 0.18); for (const sz of [-1, 1]) B.beam([px, 0, sz * 0.15], [px, 0.42, sz * 0.05], 0.06, M.timber); B.box(0.06, 0.06, 0.28, M.timber, px, 0.25, 0); }
  B.pop();
}
function table(B, M, x, z, len, ry, wid) {
  B.push(x, 0, z, ry || 0); wid = wid || 0.8;
  B.box(len, 0.07, wid, M.planks, 0, 0.78, 0, { r: 0.018 });
  for (const sx of [-1, 1]) { const px = sx * (len / 2 - 0.3); for (const sz of [-1, 1]) B.beam([px, 0, sz * wid * 0.38], [px, 0.75, sz * 0.06], 0.07, M.timber); B.box(0.07, 0.07, wid * 0.7, M.timber, px, 0.3, 0); }
  B.box(len - 0.5, 0.06, 0.06, M.timber, 0, 0.32, 0);
  B.pop();
}
function stake(B, M, x, z, h, mat) { const T = B.T; B.box(0.07, h, 0.07, mat || M.fresh, x, h / 2 - 0.12, z, { r: 0.01 }); B.add(new T.ConeGeometry(0.05, 0.08, 4), mat || M.fresh, { p: [x, h - 0.08, z], r: [0, Math.PI / 4, 0] }); }
// a lantern at (x, y, z): an iron cage round a lit pane, a glow and (optionally) a pooled light
function lantern(B, M, x, y, z, o) {
  o = o || {}; const T = B.T, s = o.s || 1;
  B.box(0.16 * s, 0.22 * s, 0.16 * s, M.window, x, y, z, { r: 0.01 });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(0.02 * s, 0.25 * s, 0.02 * s, M.iron, x + a * 0.085 * s, y, z + b * 0.085 * s, { r: 0.005 });
  B.box(0.2 * s, 0.025 * s, 0.2 * s, M.iron, x, y - 0.125 * s, z, { r: 0.006 });
  B.add(new T.ConeGeometry(0.14 * s, 0.1 * s, 4), M.iron, { p: [x, y + 0.17 * s, z], r: [0, Math.PI / 4, 0] });
  B.add(new T.TorusGeometry(0.025 * s, 0.006 * s, 4, 10), M.iron, { p: [x, y + 0.24 * s, z], uv: 'keep' });
  B.glow(x, y, z, 0.9 * s, 0xffb060, 0.55);
  if (o.light) B.light(x, y, z, 0xffb060, o.light, o.dist || 7, o.pri || 1, 0.08);
}
// the game's smith's anvil (v3Bench 'anvil', as scenery3d.js ports it): a waisted iron body, a horn, the oak stump bound with iron, a hammer and tongs
function anvil(B, M, x, z, ry, s) {
  const T = B.T; s = s || 1.15; B.push(x, 0, z, ry || 0, s);
  B.cyl(0.19, 0.17, 0.42, M.bark, 0, 0.21, 0, { seg: 16 }); const top = new T.CircleGeometry(0.17, 16); top.rotateX(-Math.PI / 2); B.add(top, M.endgrain, { p: [0, 0.421, 0], uv: 'keep' });
  for (const y of [0.08, 0.36]) { const tg = new T.TorusGeometry(0.183 - (y > 0.2 ? 0.01 : 0), 0.009, 4, 24); tg.rotateX(Math.PI / 2); B.add(tg, M.iron, { p: [0, y, 0], uv: 'keep' }); }
  const sh = new T.Shape(); sh.moveTo(-0.17, 0); sh.lineTo(0.15, 0); sh.lineTo(0.15, 0.035); sh.quadraticCurveTo(0.08, 0.05, 0.075, 0.12); sh.lineTo(0.17, 0.15); sh.lineTo(0.2, 0.25); sh.lineTo(0.12, 0.25); sh.lineTo(0.12, 0.27); sh.lineTo(-0.27, 0.27); sh.lineTo(-0.27, 0.2); sh.quadraticCurveTo(-0.16, 0.17, -0.1, 0.12); sh.quadraticCurveTo(-0.11, 0.05, -0.17, 0.035); sh.closePath();
  const eg = new T.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8 }); eg.translate(0, 0, -0.065); B.add(eg, M.iron, { p: [0, 0.42, 0] });
  const horn = new T.ConeGeometry(0.058, 0.22, 14); horn.rotateZ(-Math.PI / 2); horn.scale(1, 1, 0.85); B.add(horn, M.iron, { p: [0.31, 0.635, 0] });
  B.pole([-0.06, 0.72, 0.0], [0.24, 0.72, 0.16], 0.013, M.timber, { seg: 8 }); B.box(0.05, 0.05, 0.11, M.iron, -0.08, 0.725, -0.01, { rot: [0, 0.5, 0] });
  for (const sd of [-1, 1]) B.beam([0.12 + sd * 0.012, 0.02, 0.2], [0.24 + sd * 0.012, 0.42, 0.19], 0.012, M.iron);
  B.pop();
}
// the game's smithy forge (v3Bench 'furnace'): stone on a footing, a glowing mouth under an arched lintel, a hood narrowing to a round flue,
// coals on the hearth, bellows at its side. o { flue: false (no flue above the hood), light, stone }
function furnace(B, M, x, z, ry, s, o) {
  const T = B.T; o = o || {}; s = s || 1; B.push(x, 0, z, ry || 0, s); const st = o.stone || M.field;
  B.box(0.98, 0.14, 0.88, st, 0, 0.07, -0.05); B.box(0.9, 0.86, 0.8, st, 0, 0.57, -0.05); B.box(0.98, 0.08, 0.88, M.ashlar, 0, 1.03, -0.05);
  B.box(0.4, 0.3, 0.05, M.ember, 0, 0.42, 0.33, { r: 0.01 });
  B.add(new T.TorusGeometry(0.22, 0.05, 6, 16, Math.PI), M.ashlar, { p: [0, 0.57, 0.36] }); for (const sd of [-1, 1]) B.box(0.1, 0.32, 0.1, M.ashlar, sd * 0.22, 0.42, 0.36);
  const hood = new T.CylinderGeometry(0.2, 0.44, 0.44, 4, 1); hood.rotateY(Math.PI / 4); B.add(hood, st, { p: [0, 1.29, -0.05] });
  if (o.flue !== false) { B.cyl(0.15, 0.13, 0.9, st, 0, 1.96, -0.05, { seg: 14 }); B.cyl(0.18, 0.18, 0.07, M.ashlar, 0, 2.43, -0.05, { seg: 14 }); B.smoke(0, 2.5, -0.05, 0.9, { size: 0.8 * s }); }
  for (let i = 0; i < 9; i++) B.add(new T.DodecahedronGeometry(0.04 + (i % 3) * 0.01, 0), M.coal, { p: [-0.17 + (i % 3) * 0.17 + (i * 0.37 % 0.05), 1.09, -0.14 + Math.floor(i / 3) * 0.09], r: [i, i * 2, i * 3] });
  B.push(-0.66, 0.55, 0.05, 0);
  B.add(rboxGeo(T, 0.42, 0.025, 0.24, 0.01).clone(), M.timber, { p: [0, 0.06, 0], r: [0, 0, 0.12 - 0.3] }); B.add(rboxGeo(T, 0.42, 0.025, 0.24, 0.01).clone(), M.timber, { p: [0, -0.04, 0], r: [0, 0, -0.3] });
  B.add(rboxGeo(T, 0.36, 0.09, 0.22, 0.04).clone(), M.burlap, { p: [-0.02, 0.01, 0], r: [0, 0, -0.3] }); B.pole([0.12, -0.06, 0], [0.3, -0.12, 0], 0.025, M.iron, { r1: 0.018 });
  B.pop();
  B.fire(0, 0.3, 0.34, 0.36, 0.3, 0.9); B.glow(0, 0.45, 0.45, 1.2, 0xff7a30, 0.5); B.embers(0, 1.15, -0.05, 0.6 * s, 0.25);
  if (o.light !== false) B.light(0, 0.6, 0.7, 0xff6a20, o.light || 1.6, 9, 3, 0.25);
  B.pop();
}
function grindstone(B, M, x, z, ry) {
  const T = B.T; B.push(x, 0, z, ry || 0);
  for (const sd of [-1, 1]) { B.beam([sd * 0.2, 0, -0.25], [sd * 0.2, 0.62, 0], 0.07, M.timber); B.beam([sd * 0.2, 0, 0.25], [sd * 0.2, 0.62, 0], 0.07, M.timber); }
  B.box(0.46, 0.07, 0.07, M.timber, 0, 0.2, 0.18); B.box(0.46, 0.07, 0.07, M.timber, 0, 0.2, -0.18);
  const w = new T.CylinderGeometry(0.32, 0.32, 0.12, 22); w.rotateZ(Math.PI / 2); B.add(w, M.ashlar, { p: [0, 0.66, 0], uv: 'keep', us: [2, 0.2] });
  B.pole([-0.3, 0.66, 0], [0.34, 0.66, 0], 0.025, M.iron); B.pole([0.34, 0.66, 0], [0.34, 0.5, 0.1], 0.02, M.iron); B.pole([0.34, 0.5, 0.1], [0.46, 0.5, 0.1], 0.025, M.timber);
  B.pop();
}
function weaponRack(B, M, x, z, ry) {
  B.push(x, 0, z, ry || 0);
  for (const sd of [-1, 1]) B.box(0.07, 1.3, 0.07, M.timber, sd * 0.6, 0.65, 0); B.box(1.3, 0.07, 0.1, M.timber, 0, 1.2, 0); B.box(1.3, 0.07, 0.24, M.timber, 0, 0.12, 0.05);
  for (let i = 0; i < 4; i++) { const px = -0.42 + i * 0.28;
    B.add(rboxGeo(B.T, 0.045, 1.0, 0.008, 0.003).clone(), M.iron, { p: [px, 0.68, 0.06], r: [-0.12, 0, 0] }); B.box(0.18, 0.025, 0.04, M.brass, px, 1.2, 0.0); B.pole([px, 1.21, 0], [px, 1.38, -0.02], 0.016, M.timberDark); }
  B.pop();
}
function trough(B, M, x, z, ry, len) {
  len = len || 1.2; B.push(x, 0, z, ry || 0);
  B.box(len, 0.06, 0.5, M.planks, 0, 0.08, 0); for (const sd of [-1, 1]) B.box(len, 0.4, 0.05, M.planks, 0, 0.28, sd * 0.23); for (const sd of [-1, 1]) B.box(0.05, 0.4, 0.46, M.planks, sd * (len / 2 - 0.025), 0.28, 0);
  B.box(len - 0.1, 0.02, 0.41, M.water, 0, 0.4, 0, { r: 0.005 }); for (const sd of [-1, 1]) B.box(len + 0.04, 0.04, 0.04, M.iron, 0, 0.42, sd * 0.255, { r: 0.008 });
  B.pop();
}
function cauldron(B, M, x, y, z, s, brew) {
  const T = B.T; s = s || 1; const pts = [[0.001, 0.0], [0.16, 0.01], [0.27, 0.08], [0.32, 0.2], [0.3, 0.34], [0.27, 0.4], [0.3, 0.42], [0.29, 0.44], [0.25, 0.43], [0.27, 0.38]].map(p => [p[0] * s, p[1] * s]);
  B.lathe(pts, M.pot, x, y, z, { seg: 18 });
  const sf = new T.CircleGeometry(0.255 * s, 18); sf.rotateX(-Math.PI / 2); B.add(sf, brew ? M.brew : M.water, { p: [x, y + 0.37 * s, z], uv: 'keep' });
  for (let i = 0; i < 3; i++) { const a = i * 2.094; B.pole([x + Math.cos(a) * 0.2 * s, y + 0.06 * s, z + Math.sin(a) * 0.2 * s], [x + Math.cos(a) * 0.25 * s, y - 0.12 * s, z + Math.sin(a) * 0.25 * s], 0.025 * s, M.pot, { seg: 6 }); }
  for (const sd of [-1, 1]) B.add(new T.TorusGeometry(0.05 * s, 0.012 * s, 4, 10), M.pot, { p: [x + sd * 0.31 * s, y + 0.4 * s, z], r: [0, Math.PI / 2, 0], uv: 'keep' });
  if (brew) { B.glow(x, y + 0.45 * s, z, 1.2 * s, 0x60e060, 0.35); B.smoke(x, y + 0.45 * s, z, 0.6, { size: 0.6, col: [0.55, 0.66, 0.5], warm: 0, rise: 0.25 }); }
}
// a cooking fire: a ring of stones, crossed logs, flames, embers, smoke, a light
function fireRing(B, M, x, z, s, o) {
  const T = B.T, S3 = window.DC3D && window.DC3D.scenery; o = o || {}; s = s || 1; const R = rng(Math.round(x * 13 + z * 7) | 1);
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + R() * 0.2, rr = 0.55 * s, g = S3 ? S3.rockGeo(i + 3).clone() : new T.DodecahedronGeometry(1, 0);
    B.add(g, M.rock, { p: [x + Math.cos(a) * rr, 0.06 * s, z + Math.sin(a) * rr], r: [R() * 3, R() * 3, R() * 3], s: [0.16 * s, 0.1 * s, 0.13 * s] }); }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; log(B, M, [x + Math.cos(a) * 0.42 * s, 0.05 * s, z + Math.sin(a) * 0.42 * s], [x - Math.cos(a) * 0.05 * s, 0.32 * s, z - Math.sin(a) * 0.05 * s], 0.06 * s); }
  for (let i = 0; i < 6; i++) B.add(new T.DodecahedronGeometry(0.06 * s, 0), M.coal, { p: [x + (R() - 0.5) * 0.4 * s, 0.03 * s, z + (R() - 0.5) * 0.4 * s], r: [R() * 3, R() * 3, 0] });
  B.fire(x, 0.08 * s, z, 0.75 * s, 1.15 * s, 1); B.fire(x + 0.1 * s, 0.08 * s, z - 0.08 * s, 0.5 * s, 0.85 * s, 0.8); B.glow(x, 0.5 * s, z, 3.2 * s, 0xff8a3a, 0.45);
  B.embers(x, 0.5 * s, z, 1.2 * s, 0.3 * s); if (o.smoke !== false) B.smoke(x, 1.2 * s, z, 0.7 * s, { size: 0.9 * s, warm: 0.7 });
  if (o.light !== false) B.light(x, 0.8 * s, z, 0xff8a3a, o.light || 1.4, o.dist || 9, o.pri || 2, 0.3);
}
function tripod(B, M, x, z, h, o) {
  o = o || {}; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; B.pole([x + Math.cos(a) * 0.7, 0, z + Math.sin(a) * 0.7], [x - Math.cos(a) * 0.05, h, z - Math.sin(a) * 0.05], 0.035, M.timberDark, { seg: 7 }); }
  const ch = h - (o.drop || 0.6); B.pole([x, h - 0.02, z], [x, ch + 0.45, z], 0.008, M.iron, { seg: 4 });
}
// a signpost with the building's mark on its board
function signpost(B, M, id, x, z, ry) {
  const T = B.T; B.push(x, 0, z, ry || 0);
  B.box(0.1, 1.7, 0.1, M.timber, 0, 0.85, 0); B.add(new T.ConeGeometry(0.075, 0.1, 4), M.timber, { p: [0, 1.75, 0], r: [0, Math.PI / 4, 0] });
  B.box(0.68, 0.46, 0.05, M.planks, 0, 1.32, 0.075, { r: 0.012 }); B.add(new T.PlaneGeometry(0.6, 0.38), M['sign_' + id], { p: [0, 1.32, 0.102], uv: 'keep' });
  B.pop();
}
// a hanging sign on an iron bracket out from a wall (the frame's +z is outward)
function hangSign(B, M, id, x, y, z) {
  const T = B.T; B.push(x, y, z, 0);
  B.box(0.05, 0.05, 0.85, M.iron, 0, 0.32, 0.4, { r: 0.012 }); B.beam([0, 0.0, 0.02], [0, 0.3, 0.5], 0.035, M.iron);
  B.push(0, 0, 0.62, Math.PI / 2);
  for (const sd of [-1, 1]) B.pole([sd * 0.22, 0.31, 0], [sd * 0.22, 0.2, 0], 0.006, M.iron, { seg: 4 });
  B.box(0.56, 0.42, 0.05, M.planks, 0, 0.0, 0, { r: 0.012 }); for (const sd of [-1, 1]) B.add(new T.PlaneGeometry(0.5, 0.36), M['sign_' + id], { p: [0, 0, sd * 0.027], r: [0, sd < 0 ? Math.PI : 0, 0], uv: 'keep' });
  B.pop(); B.pop();
}
// a wall along the frame's x from -len/2 .. len/2, foot y0 .. y0 + h, thickness th centred on z = 0, with openings [{ x0, x1, y0, y1 }]
function wall(B, len, y0, h, th, mat, open, o) {
  o = o || {}; open = open || []; const xs = new Set([-len / 2, len / 2]); for (const p of open) { xs.add(clamp(p.x0, -len / 2, len / 2)); xs.add(clamp(p.x1, -len / 2, len / 2)); }
  const X = [...xs].sort((a, b) => a - b);
  for (let i = 0; i + 1 < X.length; i++) {
    const a = X[i], b = X[i + 1]; if (b - a < 1e-3) continue; const mid = (a + b) / 2; let segs = [[y0, y0 + h]];
    for (const p of open) if (mid > p.x0 && mid < p.x1) { const out = []; for (const [s0, s1] of segs) { if (p.y1 <= s0 || p.y0 >= s1) { out.push([s0, s1]); continue; } if (p.y0 > s0) out.push([s0, p.y0]); if (p.y1 < s1) out.push([p.y1, s1]); } segs = out; }
    for (const [s0, s1] of segs) if (s1 - s0 > 1e-3) B.box(b - a, s1 - s0, th, mat, mid, (s0 + s1) / 2, 0, { r: o.r !== undefined ? o.r : 0.012, uv: o.uv });
  }
}
// a lit window at (x, cy) in a wall of thickness th (frame +z outward): pane, frame, glazing bars, lintel, sill, open shutters
function windowAt(B, M, x, cy, w, h, th, o) {
  o = o || {}; const fz = th / 2, fr = o.frame || M.timber;
  B.box(w, h, 0.03, M.window, x, cy, fz - th * 0.45, { r: 0.004 });
  B.box(w + 0.02, 0.03, th * 0.9, fr, x, cy - h / 2 - 0.015, 0, { r: 0.005 }); B.box(w + 0.02, 0.03, th * 0.9, fr, x, cy + h / 2 + 0.015, 0, { r: 0.005 });
  for (const sd of [-1, 1]) { B.box(0.03, h, th * 0.9, fr, x + sd * (w / 2 + 0.015), cy, 0, { r: 0.005 }); B.box(0.07, h + 0.14, 0.07, fr, x + sd * (w / 2 + 0.035), cy, fz + 0.02, { r: 0.012 }); }
  B.box(w + 0.14, 0.07, 0.07, fr, x, cy + h / 2 + 0.035, fz + 0.02, { r: 0.012 }); B.box(0.024, h, 0.03, fr, x, cy, fz - th * 0.42, { r: 0.004 }); B.box(w, 0.024, 0.03, fr, x, cy + h * 0.08, fz - th * 0.42, { r: 0.004 });
  if (o.stone) B.box(w + 0.3, 0.14, 0.12, o.stone, x, cy + h / 2 + 0.11, fz + 0.03, { r: 0.015 });
  B.box(w + 0.24, 0.06, 0.16, o.stone || fr, x, cy - h / 2 - 0.06, fz + 0.05, { r: 0.012 });
  if (o.shutters !== false) for (const sd of [-1, 1]) { B.push(x + sd * (w / 2 + 0.07), cy, fz + 0.04, sd * 0.35); for (let k = 0; k < 2; k++) B.box(w * 0.25, h + 0.04, 0.03, M.planks, sd * (w * 0.125 + k * w * 0.25), 0, 0.02, { r: 0.006, uv: 'yx' }); for (const yy of [-h * 0.3, h * 0.3]) B.box(w * 0.45, 0.05, 0.02, M.timber, sd * w * 0.25, yy, 0.045, { r: 0.006 }); B.pop(); }
  if (o.glow !== false) B.glow(x, cy, fz + 0.15, Math.max(w, h) * 1.6, 0xffa850, 0.22);
}
// a plank door at x in a wall of thickness th (foot at y0), its stone or timber surround, a step
function doorAt(B, M, x, y0, w, h, th, o) {
  o = o || {}; const fz = th / 2, sur = o.surround || M.timber;
  B.box(w, h, 0.06, o.mat || M.planksDark, x, y0 + h / 2, fz - th * 0.4, { r: 0.008, uv: 'yx' });
  for (const yy of [0.22, h - 0.25]) B.box(w * 0.86, 0.05, 0.015, M.iron, x - w * 0.04, y0 + yy, fz - th * 0.4 + 0.035, { r: 0.004 });
  B.box(0.035, 0.12, 0.03, M.iron, x + w * 0.36, y0 + h * 0.5, fz - th * 0.4 + 0.04, { r: 0.008 });
  for (const sd of [-1, 1]) B.box(0.14, h + 0.08, th + 0.06, sur, x + sd * (w / 2 + 0.07), y0 + (h + 0.08) / 2, 0, { r: 0.018 });
  B.box(w + 0.42, 0.18, th + 0.1, sur, x, y0 + h + 0.12, 0, { r: 0.02 });
  if (o.keystone) B.box(0.18, 0.26, th + 0.14, sur, x, y0 + h + 0.14, 0, { r: 0.02 });
  if (o.step !== false && y0 > 0.02) B.box(w + 0.4, y0, 0.42, M.ashlar, x, y0 / 2, fz + 0.21, { r: 0.02 });
}
// a gable roof over w (along x, the ridge) by d (along z), its eaves at y, its ridge h above: slabs with thickness, a ridge, barge and fascia
// boards, gable ends of o.gable (a material; null leaves them open)
function gableRoof(B, M, w, d, y, h, o) {
  o = o || {}; const T = B.T, mat = o.mat || M.shingle, ov = o.ov === undefined ? 0.4 : o.ov, oe = o.oe === undefined ? 0.3 : o.oe, th = o.th || 0.12, hd = d / 2, a = Math.atan2(h, hd), sl = Math.hypot(hd, h);
  const L = w + 2 * oe, ext = ov / Math.cos(a), slab = sl + ext, trim = o.trim || M.timber;
  for (const sg of [-1, 1]) {
    // the slab's middle: half way from the ridge down the slope, lifted half its thickness off the rafters
    const s = (slab / 2 - 0.02), cy = y + h - Math.sin(a) * s + Math.cos(a) * th / 2, cz = sg * (Math.cos(a) * s + Math.sin(a) * th / 2);
    B.box(L, th, slab, mat, 0, cy, cz, { r: 0.02, rot: [sg * a, 0, 0], uv: 'xz', flipV: sg > 0 });
    const ez = sg * (hd + ov), ey = y - ov * Math.tan(a);
    if (o.fascia !== false) B.box(L, 0.16, 0.05, trim, 0, ey + 0.04, ez + sg * 0.03, { r: 0.012, rot: [sg * a, 0, 0] });
    for (const sx of [-1, 1]) B.beam([sx * (L / 2 + 0.03), ey + th * 0.6, ez + sg * 0.02], [sx * (L / 2 + 0.03), y + h + th * 0.6, 0], [0.05, 0.22], trim);
  }
  B.box(L + 0.1, 0.14, 0.22, o.ridge || M.timberDark, 0, y + h + th + 0.02, 0, { r: 0.06 });
  if (o.gable !== null) {
    const sh = new T.Shape(); sh.moveTo(-hd, 0); sh.lineTo(hd, 0); sh.lineTo(0, h * 0.98); sh.closePath();
    for (const sx of [-1, 1]) { const g = new T.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false }); g.translate(0, 0, -0.07); g.rotateY(Math.PI / 2); B.add(g, o.gable || M.plaster, { p: [sx * (w / 2 - 0.07), y, 0] }); }
    if (o.gableFrame) for (const sx of [-1, 1]) { const gx = sx * (w / 2 + 0.01); B.beam([gx, y + 0.05, -hd * 0.62], [gx, y + h * 0.62, 0], [0.09, 0.09], M.timber); B.beam([gx, y + 0.05, hd * 0.62], [gx, y + h * 0.62, 0], [0.09, 0.09], M.timber); B.box(0.09, h * 0.9, 0.1, M.timber, gx, y + h * 0.45, 0); B.box(0.09, 0.12, d * 0.98, M.timber, gx, y + 0.06, 0); }
  }
}
// a lean-to roof: one slab from the high edge (z = -d/2, y = y1) down to the low edge (z = d/2, y = y0), w along x, rafters under it
function shedRoof(B, M, w, d, y0, y1, o) {
  o = o || {}; const mat = o.mat || M.shingle, ov = o.ov || 0.3, th = o.th || 0.08, a = Math.atan2(y1 - y0, d), sl = Math.hypot(d, y1 - y0) + 2 * ov / Math.cos(a);
  B.box(w + 2 * (o.oe || 0.25), th, sl, mat, 0, (y0 + y1) / 2 + th / 2 + 0.06, 0, { rot: [a, 0, 0], uv: 'xz', flipV: true, r: 0.015 });
  const n = Math.max(2, Math.round(w / 0.7)); for (let i = 0; i <= n; i++) { const px = -w / 2 + i * w / n; B.beam([px, y1 - 0.01 + Math.tan(a) * ov, -d / 2 - ov], [px, y0 - 0.01 - Math.tan(a) * ov, d / 2 + ov], [0.08, 0.1], o.rafter || M.timber); }
}
// a four-sided pyramid roof, its eaves (half-width hw, square) at y, apex h above
function pyramidRoof(B, M, hw, y, h, o) {
  o = o || {}; const T = B.T, mat = o.mat || M.shingle, R = hw * Math.SQRT2, sl = Math.hypot(hw, h), tile = (mat.userData && mat.userData.tile) || 2, g = new T.ConeGeometry(R, h, 4, 1, true); g.rotateY(Math.PI / 4);
  B.add(g, mat, { p: [0, y + h / 2, 0], uv: 'keep', us: [hw * 8 / tile, sl / tile] });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.beam([a * hw * 1.0, y - 0.04, b * hw * 1.0], [0, y + h, 0], [0.1, 0.1], o.trim || M.timber, { roll: Math.PI / 4 });
  if (o.finial !== false) { B.cyl(0.06, 0.03, 0.5, o.fin || M.timberDark, 0, y + h + 0.2, 0, { seg: 8 }); B.add(new T.SphereGeometry(0.07, 10, 8), o.fin || M.timberDark, { p: [0, y + h + 0.48, 0] }); }
}
// a chimney stack from y0 to y1 at (x, z): o { w, mat, glow (a hot forge flue: its mouth lit, embers), smoke }
function chimney(B, M, x, z, y0, y1, o) {
  o = o || {}; const w = o.w || 0.62, mat = o.mat || M.field, cap = o.cap || M.ashlar;
  B.box(w, y1 - y0, w, mat, x, (y0 + y1) / 2, z, { r: 0.02 }); B.box(w + 0.12, 0.1, w + 0.12, cap, x, y1 - 0.12, z, { r: 0.02 });
  for (const sd of [-1, 1]) { B.box(0.08, 0.22, w + 0.12, mat, x + sd * (w / 2 + 0.02), y1 + 0.04, z, { r: 0.01 }); B.box(w - 0.04, 0.22, 0.08, mat, x, y1 + 0.04, z + sd * (w / 2 + 0.02), { r: 0.01 }); }
  B.box(w - 0.06, 0.02, w - 0.06, o.glow ? M.ember : M.dark, x, y1 - 0.05, z, { r: 0.004 });
  if (o.glow) { B.glow(x, y1 + 0.2, z, 1.6, 0xff7030, 0.5); B.embers(x, y1 + 0.15, z, o.glow, 0.18); B.fire(x, y1 - 0.05, z, w * 0.7, 0.55, 0.65); }
  if (o.smoke !== false) B.smoke(x, y1 + 0.25, z, o.smoke || 1, { size: o.size || 1.1, warm: o.glow ? 0.9 : 0.15, col: o.col });
}
// a timber frame over a wall face (the face's +z outward, at z = th/2): posts, sill and plate, braces in the bays with no opening
function frameFace(B, M, len, y0, h, th, open, o) {
  o = o || {}; const fz = th / 2 + 0.03, bays = Math.max(1, Math.round(len / (o.bay || 1.4))), bw = len / bays, mat = o.mat || M.timber;
  for (let i = 0; i <= bays; i++) { const px = -len / 2 + i * bw, cnr = i === 0 || i === bays; if (!cnr && (open || []).some(p => px > p.x0 - 0.05 && px < p.x1 + 0.05)) continue; B.box(cnr ? 0.17 : 0.13, h, 0.1, mat, px, y0 + h / 2, fz, { r: 0.016 }); }
  B.box(len + 0.1, 0.14, 0.11, mat, 0, y0 + 0.07, fz, { r: 0.016 }); B.box(len + 0.1, 0.14, 0.11, mat, 0, y0 + h - 0.07, fz, { r: 0.016 });
  if (o.mid) B.box(len, 0.1, 0.09, mat, 0, y0 + h * 0.5, fz, { r: 0.014 });
  for (let i = 0; i < bays; i++) { const a = -len / 2 + i * bw, b = a + bw; if ((open || []).some(p => p.x1 > a + 0.05 && p.x0 < b - 0.05)) continue; const up = i % 2; B.beam([up ? a + 0.07 : b - 0.07, y0 + 0.14, fz], [up ? b - 0.07 : a + 0.07, y0 + h - 0.14, fz], [0.1, 0.08], mat); }
}
// the house shell: o { w, d, base (plinth), floors: [{ h, mat, frame, quoins }], jetty, th, roof: { mat, h, ov, gable, gableFrame } | null,
// doors: [{ face, x, w, h }], windows: [{ face, x, y (above the floor), w, h, floor, stone }], chimney: { x, z, above, glow, mat } }
// faces: s (+z, the front), n (-z), e (+x), w (-x). Returns { top, ridge, W, D }
function house(B, M, o) {
  const th = o.th || 0.24, base = o.base === undefined ? 0.3 : o.base, faces = { s: [0, 1, 0], n: [0, -1, Math.PI], e: [1, 0, Math.PI / 2], w: [-1, 0, -Math.PI / 2] };
  if (base > 0) { B.box(o.w + 0.24, base, o.d + 0.24, o.plinth || M.ashlarDark, 0, base / 2, 0, { r: 0.03 }); B.box(o.w + 0.32, 0.06, o.d + 0.32, o.plinth || M.ashlarDark, 0, base - 0.03, 0, { r: 0.02 }); }
  let y = base, W = o.w, D = o.d;
  (o.floors || [{ h: 2.6 }]).forEach((F, fi) => {
    if (fi > 0 && o.jetty) { W += o.jetty * 2; D += o.jetty * 2; B.box(W + 0.12, 0.18, D + 0.12, M.timber, 0, y + 0.09, 0, { r: 0.03 });
      for (const f of ['s', 'e', 'w', 'n']) { const along = f === 's' || f === 'n', L2 = along ? W : D, [sx, sz, ry] = faces[f]; B.push(sx * (along ? 0 : W / 2), 0, sz * (along ? D / 2 : 0), ry); for (let a = -L2 / 2 + 0.2; a < L2 / 2 - 0.1; a += 0.42) B.box(0.1, 0.1, 0.22, M.timber, a, y - 0.05, -o.jetty / 2 - 0.02, { r: 0.014 }); B.pop(); }
      y += 0.18; }
    for (const f of Object.keys(faces)) {
      const [sx, sz, ry] = faces[f], along = f === 's' || f === 'n', len = along ? W + th : D - th, off = along ? D / 2 : W / 2;
      if (o.open && o.open.includes(f) && fi === 0) {   // an open face: stout posts and a beam over the gap
        B.push(sx * off, 0, sz * off, ry); const n = Math.max(1, Math.round(len / 2.4));
        for (let i = 0; i <= n; i++) B.box(0.2, F.h, 0.2, M.timber, -len / 2 + 0.1 + i * (len - 0.2) / n, y + F.h / 2, 0.02, { r: 0.025 });
        B.box(len + 0.1, 0.26, 0.24, M.timber, 0, y + F.h - 0.13, 0.02, { r: 0.025 }); B.pop(); continue;
      }
      const open = [];
      for (const op of o.openings || []) if (op.face === f && fi === 0) open.push({ x0: op.x - op.w / 2, x1: op.x + op.w / 2, y0: y - 1, y1: y + op.h, gap: op });
      for (const dd of o.doors || []) if (dd.face === f && fi === 0) open.push({ x0: dd.x - dd.w / 2, x1: dd.x + dd.w / 2, y0: y - 1, y1: y + dd.h, door: dd });
      for (const ww of o.windows || []) if (ww.face === f && (ww.floor || 0) === fi) open.push({ x0: ww.x - ww.w / 2, x1: ww.x + ww.w / 2, y0: y + ww.y - ww.h / 2, y1: y + ww.y + ww.h / 2, win: ww });
      B.push(sx * off, 0, sz * off, ry);
      wall(B, len, y, F.h, th, F.mat || M.plaster, open, { uv: F.uv });
      if (F.frame) frameFace(B, M, along ? W : D, y, F.h, th, open.map(p => ({ x0: p.x0 - 0.1, x1: p.x1 + 0.1 })), { mid: F.mid });
      if (F.quoins) for (const sd of [-1, 1]) for (let k = 0; k * 0.36 < F.h - 0.2; k++) B.box(k % 2 ? 0.32 : 0.46, 0.33, 0.07, F.quoins, sd * (len / 2 - (k % 2 ? 0.16 : 0.23)), y + 0.18 + k * 0.36, th / 2 + 0.025, { r: 0.02 });
      for (const p of open) {
        if (p.door) doorAt(B, M, p.door.x, y, p.door.w, p.door.h, th, { surround: p.door.surround, keystone: p.door.keystone, mat: p.door.mat, step: p.door.step });
        if (p.gap) { const g = p.gap; B.box(g.w + 0.6, 0.32, th + 0.1, g.lintel || M.timberDark, g.x, y + g.h + 0.16, 0, { r: 0.03 }); for (const sd of [-1, 1]) B.box(0.22, g.h, th + 0.06, M.ashlar, g.x + sd * (g.w / 2 + 0.11), y + g.h / 2, 0, { r: 0.02 }); }
        if (p.win) windowAt(B, M, p.win.x, y + p.win.y, p.win.w, p.win.h, th, { stone: p.win.stone, shutters: p.win.shutters, glow: p.win.glow, frame: p.win.frame });
      }
      B.pop();
    }
    y += F.h;
  });
  let ridge = y;
  if (o.roof) { const R = o.roof; gableRoof(B, M, W + th, D + th, y, R.h, R); ridge = y + R.h; }
  if (o.chimney) { const C2 = o.chimney; chimney(B, M, C2.x, C2.z, base, ridge + (C2.above || 0.9), C2); }
  return { top: y, ridge, W, D };
}
// a canvas fly (a sheet tied out over poles): corners a (back left) b (back right) c (front right) d (front left), sagging in the middle
function fly(B, M, a, b, c, d, sag, mat) {
  const T = B.T;
  const g = clothGeo(T, (u, v) => { const p = [0, 0, 0]; for (let k = 0; k < 3; k++) p[k] = (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v; p[1] -= sag * 16 * u * (1 - u) * v * (1 - v); return p; }, 12, 8);
  B.add(g, mat || M.canvas, { uv: 'keep' });
}
// a ridge (wall) tent: w wide (x), L long (z, its door at +z), walls hw high, ridge h; the front flaps tied back
function tent(B, M, x, z, w, L, hw, h, ry, mat) {
  const T = B.T; mat = mat || M.canvas; B.push(x, 0, z, ry || 0);
  const prof = (s) => { const u = Math.abs(s); return u < 0.5 ? [s * w, lerp(h, hw, u * 2)] : [Math.sign(s) * (w / 2 + (u - 0.5) * 0.25), lerp(hw, 0.02, (u - 0.5) * 2)]; };
  const g = clothGeo(T, (u, v) => { const [px, py] = prof(u * 2 - 1); const z0 = -L / 2 + v * L, sag = Math.sin(v * Math.PI * 2) ** 2 * 0.05 * (Math.abs(u * 2 - 1) < 0.5 ? 1 : 0.4); return [px, py - sag, z0]; }, 16, 10);
  B.add(g, mat, { uv: 'keep' });
  const back = new T.Shape(); back.moveTo(-w / 2 - 0.12, 0); back.lineTo(w / 2 + 0.12, 0); back.lineTo(w / 2, hw); back.lineTo(0, h); back.lineTo(-w / 2, hw); back.closePath();
  B.add(new T.ShapeGeometry(back), mat, { p: [0, 0, -L / 2], uv: 'xy' }); B.add(new T.ShapeGeometry(back), M.dark, { p: [0, 0, -L / 2 + 0.05] });
  for (const sd of [-1, 1]) { const fl = new T.Shape(); fl.moveTo(0, 0); fl.lineTo(sd * (w / 2 - 0.25), 0); fl.lineTo(sd * 0.12, h - 0.08); fl.closePath(); B.add(new T.ShapeGeometry(fl), mat, { p: [sd * 0.12, 0, L / 2 + 0.02], r: [0, sd * 1.1, 0], uv: 'xy' });
    B.pole([sd * (w / 2 - 0.15), 0.6, L / 2 + 0.05], [sd * (w / 2 - 0.12), 0.6, L / 2 - 0.3], 0.04, mat, { seg: 8 }); }
  B.pole([0, 0, L / 2 + 0.03], [0, h + 0.18, L / 2 + 0.03], 0.035, M.timber); B.pole([0, 0, -L / 2 - 0.03], [0, h + 0.18, -L / 2 - 0.03], 0.035, M.timber); B.pole([0, h + 0.03, -L / 2 - 0.1], [0, h + 0.03, L / 2 + 0.1], 0.03, M.timber);
  for (const sd of [-1, 1]) for (const v of [-0.35, 0.35]) { const ex = sd * (w / 2 + 0.95); rope(B, M, [sd * (w / 2 + 0.1), hw + 0.02, v * L], [ex, 0.04, v * L * 1.15], 0.05, 0.008); stake(B, M, ex, v * L * 1.15, 0.3, M.timber); }
  B.box(w - 0.1, 0.01, L - 0.1, M.dark, 0, 0.012, 0, { r: 0.004 });
  B.pop();
}
// an A-frame rack: two A legs, bars across, herb bundles hung on the bars
function dryingRack(B, M, x, z, ry, len, bars) {
  B.push(x, 0, z, ry || 0); const H = 1.7, R = rng(41);
  for (const sx of [-1, 1]) { const px = sx * len / 2; B.pole([px, 0, -0.55], [px, H, 0], 0.04, M.timberDark, { seg: 7 }); B.pole([px, 0, 0.55], [px, H, 0], 0.04, M.timberDark, { seg: 7 }); B.pole([px, 0.55, -0.4], [px, 0.55, 0.4], 0.03, M.timberDark, { seg: 6 }); }
  const ys = [H - 0.05, 1.2, 0.8].slice(0, bars || 3);
  ys.forEach((yy, k) => { const zz = k === 0 ? 0 : (k % 2 ? 1 : -1) * (H - yy) * 0.32; B.pole([-len / 2 - 0.1, yy, zz], [len / 2 + 0.1, yy, zz], 0.025, M.timber, { seg: 6 });
    for (let px = -len / 2 + 0.15; px < len / 2 - 0.05; px += 0.17 + R() * 0.06) herbBundle(B, M, px, yy - 0.03, zz, 0.32 + R() * 0.15, R() * 3, R() < 0.35 ? M.flowers : R() < 0.6 ? M.leafDry : M.leaf); });
  B.pop();
}
function herbBundle(B, M, x, y, z, L, ry, mat) {
  const T = B.T; for (let i = 0; i < 2; i++) { const pl = new T.PlaneGeometry(L * 0.55, L); pl.translate(0, -L / 2, 0); B.add(pl, mat, { p: [x, y, z], r: [Math.PI, ry + i * Math.PI / 2, 0], uv: 'keep' }); }
  B.add(new T.CylinderGeometry(0.018, 0.018, 0.05, 6), M.rope, { p: [x, y - 0.03, z] });
}
function plants(B, M, x, z, w, d, n, seed, mat) {
  const T = B.T, R = rng(seed || 5); for (let i = 0; i < n; i++) { const px = x + (R() - 0.5) * w, pz = z + (R() - 0.5) * d, s = 0.25 + R() * 0.25; for (let k = 0; k < 2; k++) { const pl = new T.PlaneGeometry(s, s); pl.translate(0, s / 2, 0); B.add(pl, mat || (R() < 0.25 ? M.flowers : M.leaf), { p: [px, 0.18, pz], r: [0, R() * 3 + k * 1.57, 0], uv: 'keep' }); } }
}
function raisedBed(B, M, x, z, w, d, ry, n, seed) {
  B.push(x, 0, z, ry || 0); for (const sd of [-1, 1]) { B.box(w, 0.26, 0.06, M.planksDark, 0, 0.13, sd * d / 2); B.box(0.06, 0.26, d, M.planksDark, sd * w / 2, 0.13, 0); }
  B.box(w - 0.06, 0.2, d - 0.06, M.soil, 0, 0.1, 0, { r: 0.03 }); plants(B, M, 0, 0, w - 0.25, d - 0.2, n || Math.round(w * d * 9), seed); B.pop();
}
function bottles(B, M, x, y, z, n, seed) {
  const R = rng(seed || 9), mats = [M.bottleR, M.bottleG, M.bottleB, M.bottleA];
  for (let i = 0; i < n; i++) { const s = 0.8 + R() * 0.6, m = mats[Math.floor(R() * 4)], px = x + (i - (n - 1) / 2) * 0.14, pz = z + (R() - 0.5) * 0.05;
    B.lathe([[0.001, 0], [0.045, 0], [0.05, 0.02], [0.05, 0.1], [0.022, 0.14], [0.015, 0.19], [0.018, 0.2], [0.001, 0.2]].map(p => [p[0] * s, p[1] * s]), m, px, y, pz, { seg: 10 });
    B.cyl(0.013 * s, 0.013 * s, 0.03 * s, M.timber, px, y + 0.205 * s, pz, { seg: 6 }); }
}
function candles(B, M, x, z, y0, n, seed) {
  const R = rng(seed || 13); for (let i = 0; i < n; i++) { const a = R() * 6.283, d = 0.04 + R() * 0.12, h = 0.07 + R() * 0.12, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    B.cyl(0.018, 0.02, h, M.wax, cx, y0 + h / 2, cz, { seg: 8 }); B.fire(cx, y0 + h, cz, 0.05, 0.1, 0.9); }
  B.glow(x, y0 + 0.2, z, 0.9, 0xffc070, 0.4);
}
// a menhir: the image-to-3D standing stone when its file is here (C.models.menhir), else a tall chipped stone of the game's
function menhir(B, M, C, x, z, h, ry, tilt) {
  const T = B.T, d = C.models.menhir;
  if (d) { B.add(modelGeo(T, d, true), C.menhirMat, { p: [x, -0.03 * h, z], r: [tilt || 0, ry || 0, (tilt || 0) * 0.5], s: h, uv: 'keep', us: [2, 2] }); return; }
  const S3 = window.DC3D && window.DC3D.scenery, g = S3 ? S3.rockGeo(29).clone() : new T.DodecahedronGeometry(1, 1);
  B.add(g, M.rock, { p: [x, h * 0.45, z], r: [tilt || 0, ry || 0, 0], s: [h * 0.2, h * 0.5, h * 0.15] });
}
// a model shipped beside the page { box, p, n, c, i, i32 } -> BufferGeometry (no colour attribute here: the builder keeps position, normal, uv;
// models with their own colours are drawn by C.modelMesh)
function b64(s, Type) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
function modelData(d) {
  if (d._g) return d._g;
  const p = b64(d.p, Uint16Array), nn = b64(d.n, Int8Array), cc = b64(d.c, Uint8Array), ix = b64(d.i, d.i32 ? Uint32Array : Uint16Array), Bx = d.box, nv = p.length / 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) {
    for (let a = 0; a < 3; a++) { pos[i * 3 + a] = Bx[a] + (Bx[a + 3] - Bx[a]) * p[i * 3 + a] / 65535; nor[i * 3 + a] = nn[i * 3 + a] / 127; col[i * 3 + a] = Math.pow(cc[i * 3 + a] / 255, 2.2); }
    const ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]), az = Math.abs(nor[i * 3 + 2]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (ax >= ay && ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
  }
  return (d._g = { pos, nor, col, uv, ix });
}
function modelGeo(T, d, withColour) {
  const q = modelData(d), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(q.pos.slice(), 3)); g.setAttribute('normal', new T.BufferAttribute(q.nor.slice(), 3));
  g.setAttribute('uv', new T.BufferAttribute(q.uv.slice(), 2)); if (withColour) g.setAttribute('color', new T.BufferAttribute(q.col.slice(), 3)); g.setIndex(new T.BufferAttribute(q.ix.slice(), 1)); return g;
}

// ------------------------------------------------------------------ the buildings. Each: BUILD[id][tier](B, M, C, level) in its plot's frame (the front, +z, toward the fire)
// tier 0: an empty marked plot - stakes, a rope round it, pegs with rags, a signpost with the building's mark, a spade in a heap of earth
function plot(B, M, id, P) {
  const T = B.T, hw = P.w / 2 - 0.35, hd = P.d / 2 - 0.35, cs = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  for (const [x, z] of cs) stake(B, M, x, z, 0.75, M.fresh);
  for (let i = 0; i < 4; i++) { const a = cs[i], b = cs[(i + 1) % 4]; rope(B, M, [a[0], 0.52, a[1]], [b[0], 0.52, b[1]], 0.08, 0.011); }
  const R = rng(id.length * 31 + 7);
  for (let i = 0; i < 4; i++) { const x = lerp(-hw, hw, 0.25 + i * 0.17), z = i % 2 ? -hd : hd; stake(B, M, x, z + (i % 2 ? 0.0 : 0.0), 0.36, M.fresh); }
  for (const [x, z] of [cs[1], cs[3]]) { const g = new T.PlaneGeometry(0.16, 0.22, 2, 2); B.add(g, M.clothRed, { p: [x + 0.08, 0.5, z], r: [0, 0.3, 0.12], uv: 'keep' }); }
  signpost(B, M, id, -hw + 0.9, hd + 0.05, 0.25);
  // a heap of dug earth with a spade in it, a few stones turned up
  const S3 = window.DC3D && window.DC3D.scenery;
  const heap = S3 ? S3.lumpy(2, 0.25, 77, true).clone() : new T.SphereGeometry(1, 12, 8); B.add(heap, M.soil, { p: [hw - 1.0, -0.05, -hd + 0.9], s: [0.55, 0.28, 0.45] });
  B.push(hw - 0.95, 0.2, -hd + 0.85, 0.4); B.box(0.2, 0.26, 0.02, M.iron, 0, 0.05, 0, { rot: [0.25, 0, 0.15], r: 0.006 }); B.pole([0.03, 0.14, 0.02], [0.18, 1.0, 0.24], 0.018, M.timber); B.pop();
  for (let i = 0; i < 4; i++) { const g = S3 ? S3.rockGeo(i + 40).clone() : new T.DodecahedronGeometry(1, 0); B.add(g, M.rock, { p: [hw - 1.6 + R() * 0.7, 0.04, -hd + 0.4 + R() * 1.0], r: [R() * 3, R() * 3, R() * 3], s: 0.08 + R() * 0.06 }); }
}
const BUILD = {};
BUILD.forge = [null,
  // 1: a lean-to: log posts, a plank roof falling to the front, a small stone furnace, an anvil on its stump, a quench barrel, a log pile
  (B, M) => {
    const w = 3.6, d = 2.6;
    for (const sx of [-1, 1]) { B.pole([sx * w / 2, 0, -d / 2], [sx * w / 2, 2.5, -d / 2], 0.1, M.bark, { r1: 0.085 }); B.pole([sx * w / 2, 0, d / 2], [sx * w / 2, 2.05, d / 2], 0.1, M.bark, { r1: 0.085 }); B.beam([sx * w / 2, 2.42, -d / 2 - 0.1], [sx * w / 2, 2.0, d / 2 + 0.1], [0.12, 0.14], M.timber);
      B.beam([sx * w / 2, 1.5, d / 2], [sx * (w / 2 - 0.55), 1.98, d / 2], 0.08, M.timber); }
    B.beam([-w / 2 - 0.2, 2.5, -d / 2], [w / 2 + 0.2, 2.5, -d / 2], [0.14, 0.16], M.timber); B.beam([-w / 2 - 0.2, 2.06, d / 2], [w / 2 + 0.2, 2.06, d / 2], [0.14, 0.16], M.timber);
    shedRoof(B, M, w + 0.1, d, 2.12, 2.58, { mat: M.planksDark, ov: 0.25 });
    furnace(B, M, -0.75, -0.7, 0.15, 1.0, { light: 1.5 });
    anvil(B, M, 0.75, 0.5, -0.5, 1.2);
    barrel(B, M, 1.45, 0, -0.75, 0.85, { top: M.water });
    woodpile(B, M, -2.45, 0.6, 0, 3, 1.0);
    for (let i = 0; i < 7; i++) B.add(new B.T.DodecahedronGeometry(0.07 + (i % 3) * 0.02, 0), M.timberDark, { p: [-1.75 + (i % 3) * 0.12, 0.05, -0.2 + Math.floor(i / 3) * 0.12], r: [i, i * 2, i] });
  },
  // 2: a timber smithy, open at the front: plank walls in a frame, a shingle roof, the forge inside with its flue through the roof, the anvil under the eaves
  (B, M) => {
    const h = house(B, M, { w: 5.2, d: 3.8, base: 0.2, open: ['s'], floors: [{ h: 2.7, mat: M.planks, frame: true }], windows: [{ face: 'e', x: 0, y: 1.5, w: 0.8, h: 0.7 }, { face: 'w', x: 0.4, y: 1.5, w: 0.8, h: 0.7 }], roof: { h: 1.8, mat: M.shingle, gable: M.planks } });
    furnace(B, M, -1.1, -1.05, 0, 1.4, { flue: false, light: 1.8 });
    chimney(B, M, -1.1, -1.12, 2.05, h.ridge + 0.6, { w: 0.6, glow: 0.5, smoke: 1.3 });
    anvil(B, M, 0.9, 2.45, -0.4, 1.2); barrel(B, M, 1.8, 0, 2.3, 0.8, { top: M.water }); grindstone(B, M, -1.7, 2.45, 0.3);
    weaponRack(B, M, 1.4, -1.55, 0); hangSign(B, M, 'forge', 2.55, 2.1, 1.95);
    for (let i = 0; i < 6; i++) B.add(new B.T.DodecahedronGeometry(0.07 + (i % 3) * 0.02, 0), M.timberDark, { p: [0.2 + (i % 3) * 0.12, 0.25, -1.2 + Math.floor(i / 3) * 0.12], r: [i, i * 2, i] });
  },
  // 3: stone and timber: walls of fieldstone with dressed quoins, a wide opening on the glowing forge, a timber gable, a great chimney
  // glowing and smoking, a grindstone, a rack of blades, a quench trough, sacks of charcoal
  (B, M) => {
    const h = house(B, M, { w: 6.0, d: 4.3, base: 0.25, plinth: M.ashlarDark, floors: [{ h: 3.0, mat: M.field, quoins: M.ashlar }], openings: [{ face: 's', x: -0.4, w: 2.6, h: 2.4, lintel: M.timberDark }],
      windows: [{ face: 's', x: 2.0, y: 1.5, w: 0.8, h: 0.9, stone: M.ashlar }, { face: 'w', x: 0, y: 1.5, w: 0.8, h: 0.9, stone: M.ashlar }], roof: { h: 2.3, mat: M.shingle, gable: M.plaster, gableFrame: true } });
    furnace(B, M, -0.4, -1.2, 0, 1.55, { flue: false, light: 2.2, stone: M.ashlarDark });
    chimney(B, M, 3.45, -0.6, 0, h.ridge + 1.3, { w: 1.05, mat: M.field, glow: 1.4, smoke: 1.8, size: 1.4 });
    B.box(1.05, 1.4, 0.6, M.field, 3.45, 3.6, -0.6, { r: 0.03 });
    anvil(B, M, 0.9, 2.9, -0.5, 1.25); trough(B, M, 2.2, 2.75, 0, 1.3); grindstone(B, M, -2.4, 2.75, 0.4);
    weaponRack(B, M, -2.0, -2.5, Math.PI); hangSign(B, M, 'forge', 3.0, 2.5, 2.25);
    lantern(B, M, 1.2, 2.6, 2.3, {}); B.box(0.06, 0.06, 0.32, M.iron, 1.2, 2.82, 2.27);
    for (let i = 0; i < 3; i++) sack(B, M, 2.8 + i * 0.05, 0, -2.1 + i * 0.55, 0.85, i, 30 + i);
  }
];
BUILD.tavern = [null,
  // 1: a cook-fire tent: a canvas fly on poles over a trestle table and benches, a fire with a pot on a tripod, casks and sacks
  (B, M) => {
    const a = [-2.3, 2.65, -1.5], b = [2.3, 2.65, -1.5], c = [2.3, 2.0, 1.7], d = [-2.3, 2.0, 1.7];
    for (const p of [a, b, c, d]) B.pole([p[0], 0, p[2]], [p[0], p[1] + 0.12, p[2]], 0.055, M.timber, { seg: 8 });
    B.pole([0, 0, -1.5], [0, 3.0, -1.5], 0.055, M.timber, { seg: 8 }); B.pole([0, 0, 1.7], [0, 2.45, 1.7], 0.055, M.timber, { seg: 8 });
    fly(B, M, [a[0], a[1], a[2]], [b[0], b[1], b[2]], [c[0], c[1], c[2]], [d[0], d[1], d[2]], 0.12, M.canvas);
    for (const p of [c, d]) { const ex = p[0] * 1.35, ez = p[2] + 1.1; rope(B, M, [p[0], p[1] + 0.05, p[2]], [ex, 0.04, ez], 0.05, 0.01); stake(B, M, ex, ez, 0.3, M.timber); }
    table(B, M, -0.2, 0.1, 2.6, 0); bench(B, M, -0.2, 0.85, 2.4, 0); bench(B, M, -0.2, -0.65, 2.4, 0);
    fireRing(B, M, 3.1, 1.5, 0.8, { light: 1.6, pri: 2 }); tripod(B, M, 3.1, 1.5, 1.45, { drop: 0.95 }); cauldron(B, M, 3.1, 0.5, 1.5, 0.75, false);
    barrel(B, M, -1.9, 0, -1.15, 0.85); barrel(B, M, -1.3, 0, -1.25, 0.8); sack(B, M, 1.7, 0, -1.2, 0.9, 0.4, 11); sack(B, M, 2.1, 0, -0.8, 0.85, 1.2, 12);
    lantern(B, M, 0.0, 2.25, 1.62, { light: 0.8, dist: 6 });
  },
  // 2: a timber hall: plaster in a timber frame, a shingle roof, a lit door and windows, a chimney smoking, a bench under the window, its sign
  (B, M) => {
    house(B, M, { w: 6.0, d: 4.4, base: 0.3, floors: [{ h: 2.7, mat: M.plaster, frame: true }], doors: [{ face: 's', x: 0, w: 1.0, h: 2.0 }],
      windows: [{ face: 's', x: -1.9, y: 1.35, w: 0.85, h: 0.8 }, { face: 's', x: 1.9, y: 1.35, w: 0.85, h: 0.8 }, { face: 'e', x: 0, y: 1.35, w: 0.8, h: 0.8 }, { face: 'w', x: 0, y: 1.35, w: 0.8, h: 0.8 }, { face: 'n', x: 1.2, y: 1.35, w: 0.8, h: 0.8 }],
      roof: { h: 2.1, mat: M.shingle, gable: M.plaster, gableFrame: true }, chimney: { x: 2.0, z: -1.1, above: 0.9, mat: M.field } });
    lantern(B, M, 0.85, 2.35, 2.55, { light: 1.0, dist: 7 }); B.box(0.05, 0.05, 0.4, M.iron, 0.85, 2.6, 2.4);
    hangSign(B, M, 'tavern', -1.0, 2.6, 2.4); bench(B, M, -1.9, 2.75, 1.6, 0); bench(B, M, 1.9, 2.75, 1.6, 0);
    barrel(B, M, 3.5, 0, 1.4, 0.85); barrel(B, M, 3.55, 0, 0.6, 0.85); barrel(B, M, 3.52, 0.86, 1.0, 0.8);
  },
  // 3: an inn of two floors: fieldstone below, a jettied timber floor above, many lit windows, two chimneys, a lantern either side of an
  // arched door, the sign on its bracket, tables out front
  (B, M) => {
    const h = house(B, M, { w: 7.0, d: 4.6, base: 0.4, jetty: 0.3, floors: [{ h: 2.8, mat: M.field, quoins: M.ashlar }, { h: 2.5, mat: M.plaster, frame: true }],
      doors: [{ face: 's', x: -0.7, w: 1.15, h: 2.15, surround: M.ashlar, keystone: true }],
      windows: [{ face: 's', x: 1.3, y: 1.4, w: 0.9, h: 0.95, stone: M.ashlar }, { face: 's', x: 2.8, y: 1.4, w: 0.9, h: 0.95, stone: M.ashlar }, { face: 's', x: -2.6, y: 1.4, w: 0.9, h: 0.95, stone: M.ashlar },
        { face: 's', x: -2.55, y: 1.3, w: 0.8, h: 0.85, floor: 1 }, { face: 's', x: -0.85, y: 1.3, w: 0.8, h: 0.85, floor: 1 }, { face: 's', x: 0.85, y: 1.3, w: 0.8, h: 0.85, floor: 1 }, { face: 's', x: 2.55, y: 1.3, w: 0.8, h: 0.85, floor: 1 },
        { face: 'e', x: 0.6, y: 1.4, w: 0.8, h: 0.9, stone: M.ashlar }, { face: 'e', x: 0, y: 1.3, w: 0.8, h: 0.85, floor: 1 }, { face: 'w', x: -0.6, y: 1.4, w: 0.8, h: 0.9, stone: M.ashlar }, { face: 'w', x: 0, y: 1.3, w: 0.8, h: 0.85, floor: 1 },
        { face: 'n', x: -1.5, y: 1.3, w: 0.8, h: 0.85, floor: 1 }, { face: 'n', x: 1.5, y: 1.3, w: 0.8, h: 0.85, floor: 1 }],
      roof: { h: 2.7, mat: M.shingle, gable: M.plaster, gableFrame: true } });
    chimney(B, M, -2.6, -1.3, 2.0, h.ridge + 0.9, { mat: M.ashlar, smoke: 1.2 }); chimney(B, M, 2.7, -1.0, 2.0, h.ridge + 0.6, { mat: M.ashlar, smoke: 0.9 });
    for (const sx of [-1, 1]) { lantern(B, M, -0.7 + sx * 0.95, 2.45, 2.62, { light: sx < 0 ? 1.1 : 0, dist: 7 }); B.box(0.05, 0.05, 0.36, M.iron, -0.7 + sx * 0.95, 2.7, 2.48); }
    hangSign(B, M, 'tavern', 0.4, 3.0, 2.42);
    table(B, M, 2.0, 3.6, 1.8, 0, 0.7); bench(B, M, 2.0, 3.05, 1.7, 0); bench(B, M, 2.0, 4.15, 1.7, 0);
    barrel(B, M, -3.2, 0, 2.75, 0.85); barrel(B, M, -2.65, 0, 2.85, 0.85); barrel(B, M, -2.93, 0.86, 2.8, 0.8); crate(B, M, 3.9, 0, 1.8, 1, 0.2);
    lantern(B, M, 2.0, 0.92, 3.6, { s: 0.8 });
  }
];
BUILD.library = [null,
  // 1: a scribe's tent with the flaps tied back, a writing desk under the sky with a candle and an open book, a chest of books
  (B, M) => {
    tent(B, M, -0.7, -0.4, 2.4, 2.8, 1.25, 2.25, 0, M.canvas);
    const T = B.T; B.push(1.55, 0, 1.2, -0.35); table(B, M, 0, 0, 1.3, 0, 0.62);
    B.box(0.3, 0.025, 0.22, M.wax, -0.1, 0.83, 0, { rot: [0, 0, 0.12], r: 0.006 }); B.box(0.3, 0.025, 0.22, M.wax, 0.2, 0.83, 0, { rot: [0, 0, -0.12], r: 0.006 }); B.box(0.62, 0.012, 0.24, M.clothRed, 0.05, 0.81, 0, { r: 0.004 });
    candles(B, M, -0.45, 0.1, 0.815, 3, 21); B.cyl(0.03, 0.035, 0.06, M.pot, 0.45, 0.845, 0.12, { seg: 8 }); B.pole([0.45, 0.85, 0.12], [0.5, 1.02, 0.05], 0.004, M.wax, { seg: 4 });
    B.box(0.42, 0.44, 0.4, M.planks, 0, 0.22, -0.75, { r: 0.02 }); B.pop();
    B.push(1.65, 0, -0.8, 0.3); B.box(0.9, 0.5, 0.55, M.planksDark, 0, 0.25, 0, { r: 0.03 }); for (const sx of [-0.33, 0.33]) B.box(0.06, 0.52, 0.57, M.iron, sx, 0.26, 0, { r: 0.01 }); B.box(0.92, 0.08, 0.57, M.planksDark, 0, 0.52, 0, { r: 0.02 });
    let y = 0.56; [M.clothRed, M.clothBlue, M.clothGreen, M.burlap].forEach((m, i) => { const bw = 0.42 - i * 0.04, bh = 0.07 + (i % 2) * 0.02; B.box(bw, bh, 0.3 - i * 0.02, m, -0.1 + i * 0.02, y + bh / 2, 0, { rot: [0, i * 0.2, 0], r: 0.01 }); y += bh; }); B.pop();
    lantern(B, M, 0.55, 1.7, 1.75, { light: 0.9, dist: 6 }); B.pole([0.35, 0, 1.75], [0.35, 1.95, 1.75], 0.035, M.timber); B.box(0.3, 0.04, 0.04, M.iron, 0.47, 1.93, 1.75);
    void T;
  },
  // 2: a timber library: plank walls in a frame, big lit windows, a porch over the door, a lectern under it
  (B, M) => {
    const h = house(B, M, { w: 5.0, d: 3.8, base: 0.35, floors: [{ h: 2.9, mat: M.planks, frame: true }], doors: [{ face: 's', x: 0, w: 1.0, h: 2.0 }],
      windows: [{ face: 's', x: -1.55, y: 1.45, w: 0.95, h: 1.25 }, { face: 's', x: 1.55, y: 1.45, w: 0.95, h: 1.25 }, { face: 'e', x: 0, y: 1.45, w: 0.9, h: 1.2 }, { face: 'w', x: 0, y: 1.45, w: 0.9, h: 1.2 }],
      roof: { h: 2.4, mat: M.shingle, gable: M.planks } });
    B.push(0, 0, 1.9, 0); for (const sx of [-1, 1]) B.box(0.14, 2.6, 0.14, M.timber, sx * 0.85, 1.3, 1.05); shedRoof(B, M, 2.0, 1.1, 2.55, 2.95, { ov: 0.15 }); B.pop();
    B.push(1.0, 0, 2.85, -0.4); B.box(0.1, 1.05, 0.1, M.timber, 0, 0.52, 0); B.box(0.5, 0.06, 0.38, M.planks, 0, 1.08, 0, { rot: [0.35, 0, 0] }); B.box(0.44, 0.03, 0.3, M.wax, 0, 1.12, 0.01, { rot: [0.35, 0, 0], r: 0.006 }); B.box(0.4, 0.06, 0.4, M.timber, 0, 0.03, 0); B.pop();
    hangSign(B, M, 'library', -2.4, 2.4, 1.95); lantern(B, M, -0.65, 2.3, 2.95, { light: 0.9 });
    void h;
  },
  // 3: a stone library with a round tower: dressed stone, tall lit windows, a slate roof, the tower rising at its corner under a cone of slate
  (B, M) => {
    const T = B.T;
    const h = house(B, M, { w: 5.2, d: 4.0, base: 0.45, floors: [{ h: 4.0, mat: M.ashlar }], doors: [{ face: 's', x: -0.9, w: 1.1, h: 2.3, surround: M.ashlarDark, keystone: true }],
      windows: [{ face: 's', x: 0.75, y: 2.1, w: 0.75, h: 2.0, stone: M.ashlarDark, shutters: false }, { face: 's', x: -2.15, y: 2.4, w: 0.55, h: 1.4, stone: M.ashlarDark, shutters: false },
        { face: 'w', x: -0.8, y: 2.1, w: 0.75, h: 2.0, stone: M.ashlarDark, shutters: false }, { face: 'w', x: 0.8, y: 2.1, w: 0.75, h: 2.0, stone: M.ashlarDark, shutters: false }, { face: 'e', x: -0.6, y: 2.1, w: 0.75, h: 2.0, stone: M.ashlarDark, shutters: false }],
      roof: { h: 2.4, mat: M.slate, gable: M.ashlar, trim: M.timberDark } });
    B.box(5.5, 0.16, 4.3, M.ashlarDark, 0, h.top - 0.02, 0, { r: 0.03 });
    // the tower
    const tx = 2.55, tz = 1.75, tr = 1.3, tH = 8.2;
    B.add(new T.CylinderGeometry(tr, tr + 0.12, tH, 28, 1, true), M.ashlar, { p: [tx, tH / 2, tz], uv: 'keep', us: [Math.PI * 2 * tr / 2, tH / 2] });
    B.add(new T.CylinderGeometry(tr + 0.2, tr + 0.2, 0.3, 28), M.ashlarDark, { p: [tx, 0.15, tz], uv: 'keep', us: [4, 0.15] });
    for (const yy of [3.6, tH - 0.3]) B.add(new T.CylinderGeometry(tr + 0.12, tr + 0.12, 0.26, 28), M.ashlarDark, { p: [tx, yy, tz], uv: 'keep', us: [4, 0.15] });
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; B.box(0.34, 0.2, 0.28, M.ashlarDark, tx + Math.cos(a) * (tr + 0.08), tH - 0.55, tz + Math.sin(a) * (tr + 0.08), { rot: [0, -a, 0], r: 0.02 }); }
    B.add(new T.ConeGeometry(tr + 0.45, 3.4, 28, 1, true), M.slate, { p: [tx, tH + 1.6, tz], uv: 'keep', us: [Math.PI * 2 * (tr + 0.45) / 2, 1.8] });
    B.add(new T.CylinderGeometry(tr + 0.45, tr + 0.4, 0.12, 28), M.timberDark, { p: [tx, tH - 0.12, tz] });
    B.cyl(0.05, 0.02, 0.9, M.brass, tx, tH + 3.6, tz, { seg: 8 }); B.add(new T.SphereGeometry(0.09, 12, 8), M.brass, { p: [tx, tH + 3.4, tz] });
    for (const [yy, a] of [[2.0, 0.55], [4.6, 0.25], [6.6, 0.9], [5.4, -0.55]]) { B.push(tx + Math.sin(a) * tr, yy, tz + Math.cos(a) * tr, a); B.box(0.32, 0.9, 0.12, M.window, 0, 0, -0.02, { r: 0.01 }); B.box(0.5, 0.1, 0.16, M.ashlarDark, 0, -0.5, 0.02, { r: 0.015 }); B.box(0.5, 0.14, 0.14, M.ashlarDark, 0, 0.52, 0.02, { r: 0.015 }); for (const sx of [-1, 1]) B.box(0.1, 1.0, 0.14, M.ashlarDark, sx * 0.21, 0, 0.02, { r: 0.015 }); B.glow(0, 0, 0.2, 1.0, 0xffa850, 0.25); B.pop(); }
    lantern(B, M, -0.1, 2.5, 2.3, { light: 1.0 }); B.box(0.05, 0.05, 0.36, M.iron, -0.1, 2.75, 2.15);
    hangSign(B, M, 'library', -2.5, 2.8, 2.05);
    for (let i = 0; i < 3; i++) B.box(1.6 - i * 0.2, 0.15, 0.36, M.ashlar, -0.9, 0.075 + i * 0.15, 2.48 - i * 0.18, { r: 0.02 });
  }
];
BUILD.shrine = [null,
  // 1: a standing stone in a ring of stones, offerings at its foot: candles, a bowl, flowers, coins on a flat stone
  (B, M, C) => {
    const T = B.T, S3 = window.DC3D && window.DC3D.scenery, R = rng(91);
    menhir(B, M, C, 0, -0.2, 2.7, 0.3, 0.03);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.2, g = S3 ? S3.rockGeo(i + 60).clone() : new T.DodecahedronGeometry(1, 0); B.add(g, M.rock, { p: [Math.cos(a) * 1.55, 0.08, -0.2 + Math.sin(a) * 1.55], r: [R() * 3, R() * 3, R() * 3], s: [0.22, 0.16, 0.2] }); }
    B.box(0.9, 0.12, 0.6, M.ashlarDark, 0, 0.06, 0.75, { r: 0.05 });
    candles(B, M, -0.25, 0.7, 0.12, 4, 7); B.lathe([[0.001, 0], [0.1, 0], [0.16, 0.05], [0.17, 0.09], [0.15, 0.085]], M.clay, 0.2, 0.12, 0.78, { seg: 14 });
    for (let i = 0; i < 4; i++) B.cyl(0.025, 0.025, 0.006, M.gold, 0.12 + i * 0.05, 0.125, 0.6 + (i % 2) * 0.05, { seg: 10 });
    plants(B, M, 0.35, 0.5, 0.4, 0.3, 4, 17, M.flowers); B.box(0.01, 0.01, 0.01, M.rock, 0, -1, 0);
  },
  // 2: a timber pavilion on a stone platform over the stone: carved posts on bases, a shingle pyramid roof with a finial, lanterns, prayer flags
  (B, M, C) => {
    const T = B.T;
    B.box(4.2, 0.3, 4.2, M.ashlar, 0, 0.15, 0, { r: 0.03 }); B.box(1.8, 0.15, 0.45, M.ashlar, 0, 0.075, 2.3, { r: 0.02 });
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) { B.box(0.42, 0.3, 0.42, M.ashlarDark, x, 0.45, z, { r: 0.03 }); B.box(0.24, 2.6, 0.24, M.timber, x, 1.9, z, { r: 0.04 }); B.box(0.34, 0.16, 0.34, M.timber, x, 3.1, z, { r: 0.03 });
      for (const yy of [1.0, 2.2]) B.box(0.28, 0.08, 0.28, M.timberDark, x, yy, z, { r: 0.02 }); }
    for (const s of [-1, 1]) { B.box(3.8, 0.2, 0.2, M.timber, 0, 3.25, s * 1.7, { r: 0.03 }); B.box(0.2, 0.2, 3.8, M.timber, s * 1.7, 3.25, 0, { r: 0.03 }); }
    B.push(0, 0, 0, 0); pyramidRoof(B, M, 2.35, 3.35, 1.7, { mat: M.shingle }); B.pop();
    menhir(B, M, C, 0, -0.15, 2.55, 0.3, 0.0); B.box(0.8, 0.1, 0.5, M.ashlarDark, 0, 0.35, 0.65, { r: 0.04 }); candles(B, M, -0.15, 0.62, 0.4, 4, 5); plants(B, M, 0.25, 0.62, 0.3, 0.2, 3, 19, M.flowers);
    for (const sx of [-1, 1]) { lantern(B, M, sx * 1.7, 2.65, 1.95, { light: sx < 0 ? 1.0 : 0 }); B.box(0.05, 0.05, 0.3, M.iron, sx * 1.7, 2.92, 1.83); }
    const flags = [M.clothRed, M.clothBlue, M.clothGreen, M.canvas]; rope(B, M, [-1.7, 2.95, 1.86], [1.7, 2.95, 1.86], 0.35, 0.008);
    for (let i = 1; i < 10; i++) { const t = i / 10, x = lerp(-1.7, 1.7, t), y = 2.95 - 0.35 * 4 * t * (1 - t); B.add(new T.PlaneGeometry(0.2, 0.26), flags[i % 4], { p: [x, y - 0.14, 1.87], r: [0, 0, (i % 2 - 0.5) * 0.1], uv: 'keep' }); }
  },
  // 3: a stone sanctuary: a stepped platform, a trilithon framing the great stone, an altar with a brazier burning, a ring of carved stones,
  // stone lanterns at the steps
  (B, M, C) => {
    const T = B.T;
    B.box(5.6, 0.35, 5.4, M.ashlarDark, 0, 0.175, -0.1, { r: 0.03 }); B.box(4.4, 0.3, 4.2, M.ashlar, 0, 0.5, -0.3, { r: 0.03 });
    for (let i = 0; i < 2; i++) B.box(2.0, 0.17, 0.4, M.ashlar, 0, 0.085 + i * 0.17 + 0.35 * i * 0, 2.8 - i * 0.0 + 0.0, { r: 0.02 }); B.box(2.0, 0.17, 0.4, M.ashlar, 0, 0.43, 2.1, { r: 0.02 });
    for (const sx of [-1, 1]) { B.box(0.75, 3.6, 0.7, M.ashlarDark, sx * 1.25, 0.65 + 1.8, -1.5, { r: 0.08 }); B.box(0.85, 0.25, 0.8, M.ashlar, sx * 1.25, 0.77, -1.5, { r: 0.05 }); }
    B.box(3.5, 0.6, 0.8, M.ashlarDark, 0, 0.65 + 3.6 + 0.3, -1.5, { r: 0.1 });
    menhir(B, M, C, 0, -1.55, 3.0, 0.2, 0);
    B.box(1.5, 0.85, 0.85, M.ashlar, 0, 0.65 + 0.42, 0.25, { r: 0.04 }); B.box(1.7, 0.12, 1.0, M.ashlarDark, 0, 0.65 + 0.9, 0.25, { r: 0.03 });
    B.lathe([[0.001, 0], [0.2, 0.0], [0.4, 0.12], [0.46, 0.26], [0.44, 0.27], [0.36, 0.18]], M.iron, 0, 0.65 + 0.96 + 0.2, 0.25, { seg: 20 });
    for (let i = 0; i < 3; i++) { const a = i * 2.094; B.pole([Math.cos(a) * 0.3, 1.62, 0.25 + Math.sin(a) * 0.3], [Math.cos(a) * 0.12, 1.86, 0.25 + Math.sin(a) * 0.12], 0.03, M.iron, { seg: 6 }); }
    for (let i = 0; i < 5; i++) { const a = i * 1.26; log(B, M, [Math.cos(a) * 0.32, 2.0, 0.25 + Math.sin(a) * 0.32], [-Math.cos(a) * 0.05, 2.18, 0.25 - Math.sin(a) * 0.05], 0.05); }
    B.fire(0, 2.02, 0.25, 0.9, 1.4, 1.1); B.fire(0.12, 2.02, 0.15, 0.6, 1.0, 0.8); B.glow(0, 2.4, 0.25, 3.4, 0xff8a3a, 0.55); B.embers(0, 2.4, 0.25, 1.4, 0.25); B.smoke(0, 3.3, 0.25, 0.7, { size: 0.9, warm: 0.8 });
    B.light(0, 2.7, 0.4, 0xff8a3a, 2.2, 12, 3, 0.3);
    for (const [x, z, h] of [[-2.0, -0.6, 1.6], [2.0, -0.6, 1.7], [-2.1, 1.0, 1.3], [2.15, 1.0, 1.4], [-1.8, -2.2, 1.5], [1.8, -2.2, 1.45]]) menhir(B, M, C, x, z, h, x * 0.7 + z, 0.04);
    for (const sx of [-1, 1]) { const x = sx * 1.35, z = 2.7; B.box(0.36, 0.95, 0.36, M.ashlar, x, 0.475, z, { r: 0.03 }); B.box(0.5, 0.1, 0.5, M.ashlarDark, x, 1.0, z, { r: 0.02 }); B.box(0.3, 0.3, 0.3, M.window, x, 1.2, z, { r: 0.02 });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(0.07, 0.34, 0.07, M.ashlar, x + a * 0.15, 1.2, z + b * 0.15, { r: 0.015 }); B.box(0.5, 0.12, 0.5, M.ashlarDark, x, 1.42, z, { r: 0.03 });
      B.add(new T.ConeGeometry(0.3, 0.3, 4), M.ashlarDark, { p: [x, 1.63, z], r: [0, Math.PI / 4, 0] }); B.glow(x, 1.2, z, 1.1, 0xffb060, 0.4); }
    B.light(-1.35, 1.3, 2.8, 0xffb060, 0.9, 6, 1, 0.08);
    candles(B, M, -0.55, 0.45, 1.6, 3, 31); candles(B, M, 0.55, 0.4, 1.6, 3, 33);
  }
];
BUILD.storehouse = [null,
  // 1: stores stacked under a tarp on poles: crates, barrels, sacks, lashed with rope
  (B, M) => {
    const a = [-2.0, 2.2, -1.4], b = [2.0, 2.2, -1.4], c = [2.0, 1.55, 1.3], d = [-2.0, 1.55, 1.3];
    for (const p of [a, b, c, d]) B.pole([p[0], 0, p[2]], [p[0], p[1] + 0.1, p[2]], 0.06, M.timber, { seg: 8 });
    B.pole([0, 0, -1.4], [0, 2.4, -1.4], 0.06, M.timber, { seg: 8 });
    fly(B, M, a, b, c, d, 0.18, M.tarp);
    for (const p of [a, b]) { const ex = p[0] * 1.4, ez = p[2] - 0.9; rope(B, M, [p[0], p[1], p[2]], [ex, 0.04, ez], 0.05, 0.01); stake(B, M, ex, ez, 0.3, M.timber); }
    crate(B, M, -1.2, 0, -0.6, 1, 0.1); crate(B, M, -0.55, 0, -0.75, 1, -0.05); crate(B, M, -0.9, 0.62, -0.68, 0.95, 0.25); crate(B, M, 0.4, 0, 0.3, 0.8, 0.4);
    barrel(B, M, 0.6, 0, -0.75, 0.9); barrel(B, M, 1.25, 0, -0.65, 0.9);
    sack(B, M, -1.3, 0, 0.5, 1, 0.3, 1); sack(B, M, -0.75, 0, 0.6, 0.95, 1.1, 2); sack(B, M, -1.05, 0.5, 0.55, 0.9, 0.6, 3); sack(B, M, 1.3, 0, 0.45, 0.95, 2.0, 4);
  },
  // 2: a plank shed: vertical boards on a low plinth, double doors, a shingle roof, crates and a handcart outside
  (B, M) => {
    const T = B.T;
    house(B, M, { w: 5.0, d: 3.6, base: 0.2, floors: [{ h: 2.6, mat: M.planks, uv: 'yx' }], doors: [{ face: 's', x: 0, w: 1.9, h: 2.15 }], windows: [{ face: 'e', x: 0, y: 1.6, w: 0.6, h: 0.5 }],
      roof: { h: 1.5, mat: M.shingle, gable: M.planks } });
    B.box(0.03, 2.1, 0.03, M.iron, 0, 1.27, 1.86); for (const sx of [-1, 1]) B.beam([sx * 0.9, 0.35, 1.86], [sx * 0.1, 2.1, 1.86], [0.1, 0.05], M.timber);
    crate(B, M, -2.0, 0, 2.3, 1, 0.3); crate(B, M, -1.4, 0, 2.5, 0.9, -0.2); sack(B, M, 2.0, 0, 2.3, 1, 0.5, 6); barrel(B, M, 2.75, 0, 0.9, 0.85);
    B.push(2.4, 0, -0.6, 0.15); B.box(0.9, 0.06, 1.4, M.planks, 0, 0.55, 0, { r: 0.015 }); for (const sx of [-1, 1]) { B.box(0.05, 0.25, 1.4, M.planks, sx * 0.43, 0.7, 0, { r: 0.01 }); const wh = new T.CylinderGeometry(0.32, 0.32, 0.06, 16); wh.rotateZ(Math.PI / 2); B.add(wh, M.timberDark, { p: [sx * 0.52, 0.32, 0.2], uv: 'keep' }); }
    B.pole([-0.3, 0.55, 0.7], [-0.25, 0.2, 1.6], 0.03, M.timber); B.pole([0.3, 0.55, 0.7], [0.25, 0.2, 1.6], 0.03, M.timber); sack(B, M, 0, 0.58, -0.2, 0.8, 0.3, 8); B.pop();
  },
  // 3: a barn: a tall fieldstone footing, dark boards, a steep roof, great doors with braces, a hayloft door high in the gable and a hoist beam
  // out over it with a pulley and a crate hanging on the rope, bales of hay
  (B, M) => {
    const T = B.T;
    const h = house(B, M, { w: 6.2, d: 4.6, base: 0.9, plinth: M.field, floors: [{ h: 3.0, mat: M.planksDark, uv: 'yx' }], doors: [{ face: 's', x: 0, w: 2.3, h: 2.5, step: false }],
      windows: [{ face: 's', x: -2.3, y: 1.8, w: 0.6, h: 0.6 }, { face: 's', x: 2.3, y: 1.8, w: 0.6, h: 0.6 }, { face: 'e', x: 0, y: 1.8, w: 0.6, h: 0.6 }], roof: { h: 3.2, mat: M.shingle, gable: M.planksDark, trim: M.timberDark } });
    B.box(2.5, 0.9, 0.6, M.ashlar, 0, 0.45, 2.55, { r: 0.04 }); B.beam([0, 0.86, 2.85], [0, 0.04, 4.3], [2.3, 0.1], M.planks); for (const sx of [-1, 1]) B.beam([sx * 1.1, 0.9, 2.85], [sx * 1.1, 0.06, 4.3], [0.12, 0.14], M.timber);
    for (const sx of [-1, 1]) { B.beam([sx * 1.1, 1.05, 2.45], [sx * 0.1, 3.2, 2.45], [0.12, 0.06], M.timber); B.box(1.05, 0.12, 0.06, M.timber, sx * 0.58, 2.2, 2.45); B.box(1.05, 0.12, 0.06, M.timber, sx * 0.58, 3.25, 2.45); }
    const gy = h.top + 0.4; B.box(1.1, 1.2, 0.1, M.dark, 0, gy + 0.6, 2.42, { r: 0.01 }); B.box(1.3, 0.12, 0.2, M.timber, 0, gy - 0.02, 2.45); B.box(1.3, 0.12, 0.2, M.timber, 0, gy + 1.26, 2.45); for (const sx of [-1, 1]) B.box(0.12, 1.3, 0.2, M.timber, sx * 0.6, gy + 0.6, 2.45);
    B.push(0.62, gy + 0.6, 2.5, 1.3); for (let k = 0; k < 2; k++) B.box(0.26, 1.15, 0.05, M.planks, 0.15 + k * 0.27, 0, 0, { uv: 'yx' }); B.pop();
    const hy = h.ridge - 0.45; B.box(0.22, 0.24, 2.4, M.timberDark, 0, hy, 2.15, { r: 0.03 }); B.beam([0, hy - 0.1, 2.45], [0, hy - 0.95, 2.45 + 0.0], [0.14, 0.14], M.timberDark); B.beam([0, hy - 0.05, 3.1], [0, hy - 0.9, 2.45], [0.12, 0.12], M.timberDark);
    B.add(new T.TorusGeometry(0.16, 0.04, 6, 16), M.iron, { p: [0, hy - 0.25, 3.25], r: [0, Math.PI / 2, 0], uv: 'keep' }); B.box(0.04, 0.2, 0.04, M.iron, 0, hy - 0.1, 3.25);
    const cy = 3.0; rope(B, M, [0, hy - 0.4, 3.25], [0, cy + 0.68, 3.25], 0.0, 0.016); crate(B, M, 0, cy, 3.25, 0.85, 0.3);
    for (const sx of [-1, 1]) rope(B, M, [0, cy + 0.6, 3.25], [sx * 0.24, cy + 0.53, 3.25], 0.0, 0.01);
    rope(B, M, [0, hy - 0.2, 3.4], [0.6, 0.7, 3.4], 0.25, 0.014); B.box(0.12, 0.6, 0.12, M.timber, 0.6, 0.3, 3.4);
    for (const [x, z, r, s] of [[3.75, 1.2, 0.1, 1], [3.8, 0.0, -0.1, 1], [3.78, 0.6, 0.0, 0.95]]) { B.push(x, 0, z, r); B.box(0.55, 0.45 * s, 1.0, M.hay, 0, 0.225 * s + (s < 1 ? 0.45 : 0), 0, { r: 0.06 }); for (const zz of [-0.25, 0.25]) B.box(0.57, 0.02, 0.03, M.rope, 0, 0.225 * s + (s < 1 ? 0.45 : 0), zz); B.pop(); }
    lantern(B, M, 1.55, 2.6, 2.62, { light: 0.9 }); B.box(0.05, 0.05, 0.3, M.iron, 1.55, 2.85, 2.5);
  }
];
BUILD.apothecary = [null,
  // 1: a drying rack hung with herbs, a cauldron brewing on a tripod over a small fire, jars on a crate, a bed of herbs
  (B, M) => {
    dryingRack(B, M, -0.9, -0.5, 0.1, 2.3, 3);
    fireRing(B, M, 1.6, 0.9, 0.6, { light: 1.2, smoke: false }); tripod(B, M, 1.6, 0.9, 1.5, { drop: 1.05 }); cauldron(B, M, 1.6, 0.25, 0.9, 0.8, true);
    crate(B, M, 1.7, 0, -0.9, 0.9, 0.3); bottles(B, M, 1.7, 0.56, -0.9, 4, 3);
    raisedBed(B, M, -1.4, 1.5, 1.6, 0.8, 0, 14, 7); sack(B, M, 0.6, 0, -1.4, 0.8, 0.4, 41);
  },
  // 2: a thatched cottage of plaster and timber, herbs drying under its eaves, raised beds in front, a chimney smoking
  (B, M) => {
    const h = house(B, M, { w: 4.4, d: 3.4, base: 0.25, floors: [{ h: 2.4, mat: M.plaster, frame: true }], doors: [{ face: 's', x: 0.95, w: 0.9, h: 1.95, mat: M.planks }],
      windows: [{ face: 's', x: -0.9, y: 1.3, w: 0.85, h: 0.75 }, { face: 'e', x: 0, y: 1.3, w: 0.7, h: 0.7 }, { face: 'w', x: 0, y: 1.3, w: 0.7, h: 0.7 }],
      roof: { h: 2.2, mat: M.thatch, gable: M.plaster, gableFrame: true, th: 0.3, ov: 0.5, trim: M.timberDark }, chimney: { x: -1.4, z: -0.8, above: 0.7, mat: M.field } });
    const ey = h.top - 0.1, ez = 2.05; for (let x = -2.0; x <= 2.0; x += 0.24) herbBundle(B, M, x, ey, ez, 0.35, x * 3, ((x * 10) | 0) % 3 === 0 ? M.flowers : M.leafDry);
    B.box(4.4, 0.04, 0.04, M.timber, 0, ey + 0.02, ez);
    raisedBed(B, M, -1.3, 2.75, 1.7, 0.8, 0, 14, 11); raisedBed(B, M, 2.6, 1.0, 0.8, 1.6, 0, 12, 13);
    cauldron(B, M, 2.0, 0.12, 2.6, 0.7, true); B.box(0.6, 0.12, 0.6, M.rock, 2.0, 0.06, 2.6, { r: 0.04 });
  },
  // 3: a stone and timber cottage, thatched, with a greenhouse lean-to of glass on its side, coloured bottles on a shelf by the window,
  // the brew glowing in a cauldron at the door, beds of herbs, its sign
  (B, M) => {
    const h = house(B, M, { w: 4.8, d: 3.7, base: 0.3, floors: [{ h: 2.6, mat: M.field, quoins: M.ashlar }], doors: [{ face: 's', x: 0.9, w: 0.95, h: 2.0, mat: M.planks, surround: M.ashlar }],
      windows: [{ face: 's', x: -1.05, y: 1.35, w: 1.0, h: 0.85, stone: M.ashlar }, { face: 'w', x: 0, y: 1.35, w: 0.8, h: 0.8, stone: M.ashlar }],
      roof: { h: 2.4, mat: M.thatch, gable: M.plaster, gableFrame: true, th: 0.32, ov: 0.5, trim: M.timberDark }, chimney: { x: -1.5, z: -0.9, above: 0.8, mat: M.field, col: [0.42, 0.44, 0.4] } });
    // the shelf of bottles under the window
    B.box(1.3, 0.06, 0.3, M.planks, -1.05, 0.8, 2.1, { r: 0.01 }); for (const sx of [-1, 1]) B.beam([-1.05 + sx * 0.5, 0.55, 1.98], [-1.05 + sx * 0.5, 0.78, 2.18], 0.05, M.timber); bottles(B, M, -1.05, 0.83, 2.12, 7, 5);
    // the greenhouse on the east side
    const gx0 = 2.55, gx1 = 4.25, gz = 1.6, y0 = 1.75, y1 = 2.65;
    B.box(gx1 - gx0, 0.35, 2 * gz, M.field, (gx0 + gx1) / 2, 0.175, 0, { r: 0.03 });
    for (const z of [-gz, 0, gz]) { B.box(0.08, y0 - 0.35, 0.08, M.timber, gx1, 0.35 + (y0 - 0.35) / 2, z); B.beam([gx0, y1, z], [gx1 + 0.05, y0, z], 0.08, M.timber); }
    B.box(0.08, 0.08, 2 * gz, M.timber, gx1, y0, 0); B.box(0.08, 0.08, 2 * gz, M.timber, gx1, 0.4, 0);
    for (const z of [-gz, gz]) B.box(gx1 - gx0, 0.08, 0.08, M.timber, (gx0 + gx1) / 2, 0.4, z);
    B.box(0.03, y0 - 0.43, 2 * gz - 0.08, M.glass, gx1, 0.4 + (y0 - 0.4) / 2, 0, { r: 0.005 });
    for (const z of [-gz, gz]) { const sh = new B.T.Shape(); sh.moveTo(0, 0.4); sh.lineTo(gx1 - gx0, 0.4); sh.lineTo(gx1 - gx0, y0); sh.lineTo(0, y1); sh.closePath(); B.add(new B.T.ShapeGeometry(sh), M.glass, { p: [gx0, 0, z], uv: 'xy' }); }
    { const a = Math.atan2(y1 - y0, gx1 - gx0), L = Math.hypot(gx1 - gx0, y1 - y0); B.box(L + 0.1, 0.03, 2 * gz, M.glass, (gx0 + gx1) / 2, (y0 + y1) / 2 + 0.05, 0, { rot: [0, 0, -a], r: 0.005 }); }
    raisedBed(B, M, (gx0 + gx1) / 2, -0.5, 1.2, 0.9, 0, 12, 17); raisedBed(B, M, (gx0 + gx1) / 2, 0.75, 1.2, 0.9, 0, 12, 19);
    cauldron(B, M, 0.0, 0.12, 2.7, 0.75, true); B.box(0.7, 0.12, 0.7, M.ashlarDark, 0.0, 0.06, 2.7, { r: 0.04 });
    raisedBed(B, M, -1.6, 2.85, 1.6, 0.7, 0, 12, 23); hangSign(B, M, 'apothecary', 1.75, 2.2, 1.85);
    lantern(B, M, 1.7, 1.85, 2.0, { light: 0.8 }); void h;
  }
];
BUILD.watchtower = [null,
  // 1: a low timber platform on four log legs braced crosswise, a plank deck with a rail, a ladder up the front
  (B, M) => {
    const L = 1.3, H = 2.3;
    for (const [x, z] of [[-L, -L], [L, -L], [L, L], [-L, L]]) B.pole([x, -0.1, z], [x, H + 1.0, z], 0.12, M.bark, { r1: 0.1 });
    for (const s of [-1, 1]) { B.beam([-L, 0.25, s * L], [L, H - 0.2, s * L], [0.1, 0.08], M.timber); B.beam([L, 0.25, s * L], [-L, H - 0.2, s * L], [0.1, 0.08], M.timber); B.beam([s * L, 0.25, -L], [s * L, H - 0.2, L], [0.08, 0.1], M.timber); }
    B.box(2 * L + 0.5, 0.12, 2 * L + 0.5, M.planks, 0, H, 0, { r: 0.02 }); for (const s of [-1, 1]) { B.box(2 * L + 0.5, 0.18, 0.14, M.timber, 0, H - 0.15, s * L, { r: 0.02 }); B.box(0.14, 0.18, 2 * L + 0.5, M.timber, s * L, H - 0.15, 0, { r: 0.02 }); }
    for (const s of [-1, 1]) { B.box(2 * L, 0.08, 0.08, M.timber, 0, H + 0.95, -L); B.box(0.08, 0.08, 2 * L, M.timber, s * L, H + 0.95, 0); B.box(2 * L, 0.06, 0.06, M.timber, 0, H + 0.5, -L); B.box(0.06, 0.06, 2 * L, M.timber, s * L, H + 0.5, 0); }
    for (const sx of [-0.25, 0.25]) B.beam([sx + 0.4, 0, L + 1.1], [sx + 0.4, H + 0.45, L - 0.05], [0.07, 0.07], M.timber);
    for (let i = 1; i < 9; i++) { const t = i / 9; B.box(0.55, 0.05, 0.05, M.timber, 0.4, t * (H + 0.45), lerp(L + 1.1, L - 0.05, t)); }
    crate(B, M, -0.6, H + 0.06, -0.5, 0.75, 0.3); lantern(B, M, L, H + 1.15, L, { light: 0.7 });
  },
  // 2: a taller timber tower: four leaning legs braced at two heights, a deck at six metres with a rail, a little pyramid roof on posts, a long ladder
  (B, M) => {
    const B0 = 1.5, B1 = 1.1, H = 6.0, at = (y, sx, sz) => [sx * lerp(B0, B1, y / H), y, sz * lerp(B0, B1, y / H)];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.pole(at(-0.1, sx, sz), at(H, sx, sz), 0.13, M.bark, { r1: 0.1 });
    for (const [y0, y1] of [[0.3, 3.0], [3.0, H - 0.25]]) for (const s of [-1, 1]) { B.beam(at(y0, -1, s), at(y1, 1, s), [0.09, 0.08], M.timber); B.beam(at(y0, 1, s), at(y1, -1, s), [0.09, 0.08], M.timber); B.beam(at(y0, s, -1), at(y1, s, 1), [0.08, 0.09], M.timber); B.beam(at(y0, s, 1), at(y1, s, -1), [0.08, 0.09], M.timber); }
    for (const y of [3.0]) for (const s of [-1, 1]) { B.beam(at(y, -1, s), at(y, 1, s), 0.11, M.timber); B.beam(at(y, s, -1), at(y, s, 1), 0.11, M.timber); }
    const D = B1 + 0.3; B.box(2 * D, 0.14, 2 * D, M.planks, 0, H, 0, { r: 0.02 });
    for (const [x, z] of [[-D, -D], [D, -D], [D, D], [-D, D]]) B.box(0.14, 2.3, 0.14, M.timber, x * 0.95, H + 1.15, z * 0.95, { r: 0.02 });
    for (const s of [-1, 1]) { B.box(2 * D, 0.09, 0.09, M.timber, 0, H + 1.0, s * D * 0.95); B.box(0.09, 0.09, 2 * D, M.timber, s * D * 0.95, H + 1.0, 0); B.box(2 * D, 0.07, 0.07, M.timber, 0, H + 0.55, -D * 0.95); B.box(0.07, 0.07, 2 * D, M.timber, s * D * 0.95, H + 0.55, 0); }
    pyramidRoof(B, M, D + 0.35, H + 2.3, 1.4, { mat: M.shingle });
    for (const sx of [-0.25, 0.25]) B.beam([sx, 0, B0 + 1.6], [sx, H + 0.5, D - 0.1], [0.08, 0.08], M.timber);
    for (let i = 1; i < 22; i++) { const t = i / 22; B.box(0.55, 0.05, 0.05, M.timber, 0, t * (H + 0.5), lerp(B0 + 1.6, D - 0.1, t)); }
    lantern(B, M, D * 0.95 - 0.1, H + 1.5, D * 0.95, { light: 1.0, dist: 9 });
  },
  // 3: a tall watchtower: a fieldstone base with a door, a timber lookout over it with lit windows, a crenellated top with a beacon blazing in an
  // iron basket and a banner on a pole
  (B, M) => {
    const T = B.T, S = 3.4, H0 = 4.2;
    B.box(S + 0.3, 0.35, S + 0.3, M.ashlarDark, 0, 0.175, 0, { r: 0.03 }); B.box(S, H0 - 0.35, S, M.field, 0, 0.35 + (H0 - 0.35) / 2, 0, { r: 0.03 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k * 0.4 < H0 - 0.5; k++) B.box(k % 2 ? 0.3 : 0.44, 0.36, k % 2 ? 0.44 : 0.3, M.ashlar, sx * (S / 2 - (k % 2 ? 0.13 : 0.2)), 0.55 + k * 0.4, sz * (S / 2 - (k % 2 ? 0.2 : 0.13)), { r: 0.02 });
    B.push(0, 0, S / 2, 0); doorAt(B, M, 0, 0.35, 1.0, 2.0, 0.3, { surround: M.ashlar, keystone: true }); B.box(0.12, 0.7, 0.1, M.window, -1.0, 3.0, 0.12, { r: 0.01 }); B.pop();
    B.box(S + 0.6, 0.22, S + 0.6, M.timber, 0, H0 + 0.11, 0, { r: 0.03 });
    const W = S + 0.3, H1 = H0 + 0.22, h1 = 2.6;
    B.push(0, 0, 0, 0);
    for (const f of [0, 1, 2, 3]) { B.push(0, 0, 0, f * Math.PI / 2); B.push(0, 0, W / 2, 0); wall(B, W + 0.24, H1, h1, 0.12, M.planks, [{ x0: -0.9, x1: -0.1, y0: H1 + 1.0, y1: H1 + 1.8 }, { x0: 0.4, x1: 1.2, y0: H1 + 1.0, y1: H1 + 1.8 }]);
      frameFace(B, M, W, H1, h1, 0.12, [{ x0: -1.0, x1: 0.0 }, { x0: 0.3, x1: 1.3 }], {}); for (const x of [-0.5, 0.8]) { B.box(0.8, 0.8, 0.03, M.window, x, H1 + 1.4, -0.02, { r: 0.004 }); B.box(0.95, 0.08, 0.16, M.timber, x, H1 + 0.98, 0.06); B.glow(x, H1 + 1.4, 0.2, 1.3, 0xffa850, 0.22); }
      B.pop(); for (let a = -W / 2 + 0.15; a < W / 2; a += 0.45) B.beam([a, H1 + h1 - 0.1, W / 2 - 0.1], [a * 0.85, H1 + h1 + 0.45, W / 2 + 0.35], 0.09, M.timberDark); B.pop(); }
    B.pop();
    const H2 = H1 + h1 + 0.45, D = W / 2 + 0.45; B.box(2 * D, 0.18, 2 * D, M.planks, 0, H2, 0, { r: 0.02 });
    for (const f of [0, 1, 2, 3]) { B.push(0, 0, 0, f * Math.PI / 2); B.box(2 * D, 0.55, 0.12, M.planksDark, 0, H2 + 0.36, D - 0.06, { r: 0.015 }); for (let k = 0; k < 6; k++) B.box(0.34, 0.4, 0.14, M.planksDark, -D + 0.3 + k * (2 * D - 0.6) / 5, H2 + 0.82, D - 0.06, { r: 0.015 }); B.box(0.16, 1.2, 0.16, M.timber, D - 0.08, H2 + 0.6, D - 0.08, { r: 0.02 }); B.pop(); }
    // the beacon: an iron basket of logs on a squat stand, blazing
    B.box(0.9, 0.12, 0.9, M.ashlarDark, 0, H2 + 0.15, 0, { r: 0.02 }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.pole([a * 0.35, H2 + 0.2, b * 0.35], [a * 0.22, H2 + 0.8, b * 0.22], 0.035, M.iron, { seg: 6 });
    const by = H2 + 0.8; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; B.pole([Math.cos(a) * 0.3, by, Math.sin(a) * 0.3], [Math.cos(a) * 0.55, by + 0.6, Math.sin(a) * 0.55], 0.022, M.iron, { seg: 5 }); }
    for (const yy of [by + 0.02, by + 0.6]) { const tg = new T.TorusGeometry(yy > by + 0.1 ? 0.55 : 0.3, 0.03, 5, 22); tg.rotateX(Math.PI / 2); B.add(tg, M.iron, { p: [0, yy, 0], uv: 'keep' }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05; log(B, M, [Math.cos(a) * 0.38, by + 0.15, Math.sin(a) * 0.38], [-Math.cos(a) * 0.1, by + 0.5, -Math.sin(a) * 0.1], 0.06); }
    B.fire(0, by + 0.2, 0, 1.3, 2.0, 1.2); B.fire(0.15, by + 0.2, -0.1, 0.9, 1.5, 0.9); B.fire(-0.15, by + 0.2, 0.12, 0.8, 1.3, 0.8); B.glow(0, by + 0.8, 0, 6.0, 0xff8a3a, 0.6);
    B.embers(0, by + 0.9, 0, 2.0, 0.4); B.smoke(0, by + 2.2, 0, 1.2, { size: 1.3, warm: 1.0 }); B.light(0, by + 1.0, 0, 0xff8a3a, 2.6, 16, 4, 0.3);
    // the banner on its pole at the front left corner
    const px = -D + 0.2, pz = D - 0.2; B.pole([px, H2, pz], [px, H2 + 3.6, pz], 0.05, M.timberDark, { seg: 8 }); B.box(1.05, 0.05, 0.05, M.timberDark, px + 0.5, H2 + 3.45, pz); B.add(new T.SphereGeometry(0.08, 10, 8), M.brass, { p: [px, H2 + 3.65, pz] });
    const bg = new T.PlaneGeometry(0.9, 1.8, 6, 14); bg.translate(0.45, -0.9, 0); const bn = new T.Mesh(bg, M.banner); bn.castShadow = true; bn.name = 'camp:banner'; B.obj(bn, px + 0.05, H2 + 3.42, pz, Math.PI / 4);
    lantern(B, M, 0.7, H0 - 1.0, S / 2 + 0.2, {}); B.box(0.05, 0.05, 0.3, M.iron, 0.7, H0 - 0.75, S / 2 + 0.07);
  }
];
// construction: scaffolding round a box (poles, ledgers, a deck of planks, braces), and a pile of timber and stone at its front corner
function scaffold(B, M, bb) {
  const x0 = bb.min.x - 0.55, x1 = bb.max.x + 0.55, z0 = bb.min.z - 0.55, z1 = bb.max.z + 0.55, top = Math.min(14, Math.max(1.6, bb.max.y * 0.92)), R = rng(5);
  const xs = [], zs = [], nx = Math.max(1, Math.round((x1 - x0) / 2.2)), nz = Math.max(1, Math.round((z1 - z0) / 2.2));
  for (let i = 0; i <= nx; i++) xs.push(lerp(x0, x1, i / nx)); for (let i = 0; i <= nz; i++) zs.push(lerp(z0, z1, i / nz));
  const posts = []; for (const x of xs) { posts.push([x, z0]); posts.push([x, z1]); } for (const z of zs.slice(1, -1)) { posts.push([x0, z]); posts.push([x1, z]); }
  for (const [x, z] of posts) B.pole([x, -0.1, z], [x + (R() - 0.5) * 0.05, top + 0.6, z + (R() - 0.5) * 0.05], 0.05, M.fresh, { seg: 7 });
  for (let y = 1.0; y < top + 0.3; y += 1.8) {
    B.pole([x0 - 0.15, y, z1], [x1 + 0.15, y, z1], 0.04, M.fresh, { seg: 6 }); B.pole([x0 - 0.15, y + 0.05, z0], [x1 + 0.15, y + 0.05, z0], 0.04, M.fresh, { seg: 6 });
    B.pole([x0, y + 0.1, z0 - 0.15], [x0, y + 0.1, z1 + 0.15], 0.04, M.fresh, { seg: 6 }); B.pole([x1, y + 0.1, z0 - 0.15], [x1, y + 0.1, z1 + 0.15], 0.04, M.fresh, { seg: 6 });
    for (let i = 0; i < Math.round((x1 - x0) / 0.9); i++) B.box(0.85, 0.04, 0.24, M.fresh, x0 + 0.45 + i * 0.9, y + 0.07, z1 + 0.12 * (i % 2 ? 1 : -1) + 0.02, { r: 0.008, rot: [0, (R() - 0.5) * 0.04, 0] });
  }
  B.pole([x0, 0.2, z1 + 0.05], [lerp(x0, x1, 0.5), Math.min(top, 3.6), z1 + 0.05], 0.035, M.fresh, { seg: 6 }); B.pole([x1, 0.2, z0 - 0.05], [lerp(x0, x1, 0.5), Math.min(top, 3.6), z0 - 0.05], 0.035, M.fresh, { seg: 6 });
  // the pile
  const px = x1 - 0.6, pz = z1 + 1.05;
  for (let i = 0; i < 6; i++) B.box(2.2, 0.06, 0.24, M.fresh, px - 0.5, 0.05 + Math.floor(i / 3) * 0.065, pz - 0.3 + (i % 3) * 0.25, { r: 0.008, rot: [0, 0.03 * (i - 3), 0] });
  for (let i = 0; i < 3; i++) B.box(2.4, 0.12, 0.12, M.fresh, px - 0.5, 0.2 + i * 0.0 + 0.0 + 0.07 + 0.065, pz - 0.25 + i * 0.25, { r: 0.015 });
  for (let i = 0; i < 5; i++) B.box(0.45, 0.3, 0.35, M.ashlar, px + 1.2 + (i % 3) * 0.48 - 0.3, 0.15 + Math.floor(i / 3) * 0.3, pz - 0.1 + (i % 2) * 0.05, { r: 0.03 });
  sack(B, M, px - 2.1, 0, pz, 0.85, 0.4, 51); barrel(B, M, px - 2.0, 0, pz - 0.7, 0.75);
  return { x0, x1, z0, z1, top };
}
// the hammer at work on the scaffold: an iron head on an ash handle (its own little group; the camp swings it)
function hammerGroup(T, M) {
  const B = Builder(T); B.pole([0, 0, 0], [0, 0.42, 0], 0.016, M.timber, { seg: 8 }); B.box(0.07, 0.07, 0.17, M.iron, 0, 0.43, 0, { r: 0.012 });
  const r = mergePieces(T, B.pieces, false, 3), g = new T.Group(); for (const m of r.meshes) { m.castShadow = true; g.add(m); } g.name = 'camp:hammer'; return g;
}

// ------------------------------------------------------------------ the place: where the ground is trodden, how it rises at the edges
const PATHS = [[[2.4, 40], [1.6, 24], [0.6, 12], [0, 5]], [[0, -5], [0.5, -11], [0, -18.8]]];
function segDist(px, pz, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); }
function plotLocal(p, x, z) { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.ry), s = Math.sin(p.ry); return [dx * c - dz * s, dx * s + dz * c]; }
function plotWorld(p, lx, lz) { const c = Math.cos(p.ry), s = Math.sin(p.ry); return [p.x + lx * c + lz * s, p.z - lx * s + lz * c]; }
// 0 grass .. 1 bare trodden earth
function dirtAt(x, z) {
  let d = smooth(6.6, 4.0, Math.hypot(x, z));
  for (const P of PATHS) for (let i = 0; i + 1 < P.length; i++) d = Math.max(d, smooth(2.0, 0.9, segDist(x, z, P[i], P[i + 1])));
  for (const id of IDS) {
    const p = PLOTS[id], l = plotLocal(p, x, z), qx = Math.abs(l[0]) - (p.w / 2 - 0.2), qz = Math.abs(l[1]) - (p.d / 2 - 0.2), sd = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 0.5;
    d = Math.max(d, smooth(1.0, -0.6, sd) * 0.9);
    const f = plotWorld(p, 0, p.d / 2), k = Math.hypot(p.x, p.z), e = [p.x / k * 4.8, p.z / k * 4.8];
    d = Math.max(d, smooth(1.4, 0.55, segDist(x, z, f, e)) * 0.85);
  }
  d = Math.max(d, smooth(5.0, 2.6, Math.hypot(x * 0.8, (z + 18.2) * 1.4)));
  return d;
}
function groundY(x, z) {
  const r = Math.hypot(x * 0.9, z > 0 ? z * 0.8 : z), rise = smooth(25, 48, r) * (1.2 + 3.0 * fbm(x / 9 + 50, z / 9 + 50, 64, 201, 3));
  return rise + smooth(-17.5, -20.6, z) * 1.0 * smooth(4.2, 7.5, Math.abs(x));
}
function cliffZ(x) { const u = Math.abs(x) / 38; return CLIFF_Z + 15 * smooth(0.42, 1.05, u) * smooth(0.42, 1.05, u) + 1.2 * Math.sin(x * 0.11); }
function cliffH(x) { return 13.5 + 4.5 * fbm(x / 14 + 9, 3, 64, 211, 3) - 7 * smooth(0.65, 1.05, Math.abs(x) / 38); }

// ------------------------------------------------------------------ adopting the game's pieces (DC3D.scenery): every geometry, material and texture
// is copied, so the camp frees its own and leaves the game's caches (and the battle scene) alone
function adopt(T, C, root) {
  const mats = new Map(), texs = new Map();
  const tcopy = (t) => { if (!t || !t.isTexture) return t; if (!texs.has(t)) { const c = t.clone(); c.needsUpdate = true; C.own.tex.add(c); texs.set(t, c); } return texs.get(t); };
  const mcopy = (m) => {
    if (!m) return m; if (mats.has(m)) return mats.get(m);
    const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = Object.assign({}, m.userData);
    for (const k of ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'specularMap']) if (c[k]) c[k] = tcopy(c[k]);
    if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; c.uniforms[k] = v && v.isTexture ? { value: tcopy(v) } : m.uniforms[k]; }
    C.own.mat.add(c); mats.set(m, c); return c;
  };
  root.traverse((o) => {
    if (o.geometry) { o.geometry = o.geometry.clone(); C.own.geo.add(o.geometry); }
    if (o.material) o.material = Array.isArray(o.material) ? o.material.map(mcopy) : mcopy(o.material);
    if (o.customDepthMaterial) o.customDepthMaterial = mcopy(o.customDepthMaterial);
  });
  return root;
}

// ------------------------------------------------------------------ the sky: a dusk dome, the sun just down behind the trees to the west, the first stars
const SKY_FS = `
uniform vec3 uTop, uMid, uHor, uSun, uSunDir; uniform float uT;
varying vec3 vD;
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  vec3 d = normalize(vD); float y = d.y;
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.22, y)); c = mix(c, uTop, smoothstep(0.18, 0.75, y));
  float s = max(0.0, dot(d, uSunDir)); c += uSun * (pow(s, 6.0) * 0.55 + pow(s, 40.0) * 0.5) * (1.0 - smoothstep(0.0, 0.5, y));
  c = mix(c, vec3(0.06, 0.06, 0.08), smoothstep(0.0, -0.08, y));
  vec2 g = vec2(atan(d.z, d.x) * 120.0, y * 160.0); vec2 gi = floor(g); float st = h21(gi); vec2 gf = fract(g) - 0.5;
  float star = step(0.986, st) * smoothstep(0.32, 0.0, length(gf)) * smoothstep(0.2, 0.6, y) * (0.6 + 0.4 * sin(uT * 2.0 + st * 80.0));
  c += vec3(0.9, 0.92, 1.0) * star * 0.8;
  gl_FragColor = vec4(c, 1.0);
}`;

// ------------------------------------------------------------------ the camp
const DIR = (() => { try { const s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, '') : ''; } catch (e) { return ''; } })();
const MODELS = {}; // name -> 'loading' | 'ok' | 'bad'
function loadModel(name, done) {
  const G = window.DCIdleCamp || (window.DCIdleCamp = {});
  if (G[name]) { done(G[name]); return; }
  const k = MODELS[name]; if (k === 'bad') { done(null); return; }
  (loadModel.wait[name] || (loadModel.wait[name] = [])).push(done);
  if (k === 'loading') return; MODELS[name] = 'loading';
  const s = document.createElement('script'); s.src = DIR + 'models/camp-' + name + '.js'; s.async = true;
  const fin = (ok) => { MODELS[name] = ok && G[name] ? 'ok' : 'bad'; const w = loadModel.wait[name] || []; loadModel.wait[name] = []; for (const f of w) try { f(G[name] || null); } catch (e) { console.warn('camp3d: ' + (e && e.message || e)); } };
  s.onload = () => fin(true); s.onerror = () => fin(false); document.head.appendChild(s);
}
loadModel.wait = {};

function create(o) {
  o = o || {};
  if (!available() || !o.canvas) return null;
  const T = window.THREE, S3 = window.DC3D && window.DC3D.scenery ? window.DC3D.scenery : null, cv = o.canvas;
  let qName = QUALITY[o.quality] ? o.quality : 'medium', Q = QUALITY[qName];
  let calm = o.calm != null ? !!o.calm : (() => { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } })();
  let R = null, raf = 0, last = 0, running = false, disposed = false;
  try { R = new T.WebGLRenderer({ canvas: cv, antialias: Q.aa, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return null; }
  R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.45; R.setClearColor(0x2a2633, 1);
  R.shadowMap.enabled = !!Q.shadows; R.shadowMap.type = Q.soft ? T.PCFSoftShadowMap : T.PCFShadowMap;
  const C = { T, own: { tex: new Set(), mat: new Set(), geo: new Set() }, REV: { value: 10 }, WAVE: { value: 0 }, FT: { value: 0 }, GT: { value: 0 }, aniso: Math.min(8, R.capabilities.getMaxAnisotropy()), models: {} };
  const scene = new T.Scene(); scene.name = 'camp';
  const FOG = new T.Color(0x3a3644); scene.fog = new T.Fog(FOG, 60, 220);
  const cam = new T.PerspectiveCamera(30, 1, 0.5, 600);
  const M = makeMaterials(T, C);
  // the image-to-3D models' surface: their own colours over the rock's grain
  const mdl = (name) => { const m = M.patch(new T.MeshStandardMaterial({ vertexColors: true, color: 0xb8b2a8, normalMap: M.rock.normalMap, normalScale: new T.Vector2(0.25, 0.25), roughness: 0.9 })); m.name = name; m.userData.tile = 1; C.own.mat.add(m); return m; };
  C.menhirMat = mdl('menhir'); C.portalMat = mdl('portal');
  const own = (x) => { if (x.geometry) C.own.geo.add(x.geometry); if (x.material) for (const m of [].concat(x.material)) C.own.mat.add(m); return x; };

  // ---------------------------------------------------------- lights: dusk sky, the last warm light low in the west, a cool fill, the pooled fire lights
  const hemi = new T.HemisphereLight(0x9098c8, 0x4a3a2c, 1.7); scene.add(hemi);
  const sun = new T.DirectionalLight(0xffa868, 2.3); sun.position.set(-34, 30, 26); scene.add(sun); scene.add(sun.target); sun.target.position.set(0, 0, -3);
  const fill = new T.DirectionalLight(0x7a8ac0, 0.8); fill.position.set(18, 20, 22); scene.add(fill);
  const pool = []; for (let i = 0; i < LIGHTS; i++) { const l = new T.PointLight(0xff9040, 0, 10, 2); l.position.set(0, -50, 0); scene.add(l); pool.push({ l, a: null }); }
  function setShadows() {
    R.shadowMap.enabled = !!Q.shadows; R.shadowMap.type = Q.soft ? T.PCFSoftShadowMap : T.PCFShadowMap; sun.castShadow = !!Q.shadows;
    if (Q.shadows) { const s = sun.shadow; s.mapSize.set(Q.shadowSize, Q.shadowSize); s.bias = -0.0006; s.normalBias = 0.04; s.radius = Q.soft ? 3 : 1; const c = s.camera; c.left = -36; c.right = 36; c.top = 32; c.bottom = -32; c.near = 1; c.far = 140; c.updateProjectionMatrix(); if (s.map) { s.map.dispose(); s.map = null; } }
    for (const m of C.own.mat) m.needsUpdate = true;
  }
  setShadows();

  // ---------------------------------------------------------- the effects systems
  const fires = FireBatch(T, C); scene.add(fires.mesh);
  const smoke = Particles(T, C, MAX_PARTS, false); scene.add(smoke.pts);
  const embers = Particles(T, C, MAX_EMBERS, true); scene.add(embers.pts);
  smoke.mat.uniforms.fogColor.value = FOG; smoke.mat.uniforms.fogNear.value = scene.fog.near; smoke.mat.uniforms.fogFar.value = scene.fog.far;

  // ---------------------------------------------------------- the place
  const env = new T.Group(); env.name = 'camp:env'; scene.add(env);
  const envFx = { fires: [], glows: [], smoke: [], embers: [], lights: [] };
  function envFrom(B) { for (const k of Object.keys(envFx)) for (const a of B.fx[k]) envFx[k].push(a); }
  // the sky dome and the far hills
  { const m = new T.ShaderMaterial({ uniforms: { uTop: { value: new T.Color(0x18203c) }, uMid: { value: new T.Color(0x4a4a6e) }, uHor: { value: new T.Color(0xc0806a) }, uSun: { value: new T.Color(0xff9050) }, uSunDir: { value: new T.Vector3(-0.8, 0.06, 0.6).normalize() }, uT: C.FT },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: SKY_FS, side: T.BackSide, depthWrite: false, fog: false });
    const sky = own(new T.Mesh(new T.SphereGeometry(400, 32, 16), m)); sky.renderOrder = -10; sky.frustumCulled = false; sky.name = 'camp:sky'; env.add(sky);
    if (S3) for (const [kind, r, h, col, seed] of [['hills', 260, 60, 0x2c3044, 7], ['trees', 190, 26, 0x1a1e1c, 11]]) {
      const t = S3.horizon(kind, seed).clone(); t.needsUpdate = true; t.wrapS = T.RepeatWrapping; t.repeat.x = 3; t.colorSpace = T.SRGBColorSpace; C.own.tex.add(t);
      const g = new T.CylinderGeometry(r, r, h, 96, 1, true); g.translate(0, h / 2 - 4, 0);
      const me = own(new T.Mesh(g, new T.MeshBasicMaterial({ map: t, color: col, transparent: true, side: T.BackSide, fog: false, depthWrite: false }))); me.renderOrder = -9; me.frustumCulled = false; env.add(me);
    } }
  // the ground: the trodden layout painted on a canvas over the middle, a tiled relief over all of it
  { const N = 2048, W = 128, c = canvas(N), x = c.getContext('2d');
    const gt = paint('grassTile', 256, (i, j, o) => { const g = fbm(i / 24, j / 24, 11, 221, 4), f = fbm(i / 5, j / 5, 51, 223, 2), dry = smooth(0.55, 0.75, fbm(i / 60, j / 60, 4, 225, 3)); const k = 0.55 + g * 0.45 + f * 0.25;
      o[0] = lerp(70, 104, dry) * k; o[1] = lerp(88, 92, dry) * k; o[2] = lerp(42, 52, dry) * k; o[3] = 0; }, 0);
    const dt = paint('dirtTile', 256, (i, j, o) => { const g = fbm(i / 20, j / 20, 13, 231, 4), cc = cells(i / 7, j / 7, 37, 233, 1), peb = cc[0] < 0.16 && hash2(cc[2], 0, 235) > 0.6 ? 1 : 0, wet = smooth(0.6, 0.75, fbm(i / 50, j / 50, 5, 237, 3)); const k = (0.6 + g * 0.45) * (1 - wet * 0.25);
      o[0] = peb ? 140 * k : 112 * k; o[1] = peb ? 132 * k : 90 * k; o[2] = peb ? 120 * k : 66 * k; o[3] = 0; }, 0);
    const pat = (cvs, s) => { const p = x.createPattern(cvs, 'repeat'); p.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0])); return p; };
    x.fillStyle = pat(gt.c, 0.44); x.fillRect(0, 0, N, N);
    const MN = 384, mc = canvas(MN), mx = mc.getContext('2d'), md = mx.createImageData(MN, MN), vc = canvas(128), vx = vc.getContext('2d'), vd = vx.createImageData(128, 128);
    for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) { const wx = (i + 0.5) / MN * W - W / 2, wz = (j + 0.5) / MN * W - W / 2, d = dirtAt(wx, wz), n = fbm(wx / 2.2 + 99, wz / 2.2 + 99, 64, 241, 4);
      const a = smooth(0.32, 0.62, d + (n - 0.5) * 0.42); const q = (j * MN + i) * 4; md.data[q] = md.data[q + 1] = md.data[q + 2] = 255; md.data[q + 3] = a * 255; }
    mx.putImageData(md, 0, 0);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const n = fbm(i / 18, j / 18, 8, 251, 4), q = (j * 128 + i) * 4; vd.data[q] = vd.data[q + 1] = vd.data[q + 2] = 128 + (n - 0.5) * 160; vd.data[q + 3] = 255; }
    vx.putImageData(vd, 0, 0);
    const dc = canvas(N), dx2 = dc.getContext('2d'); dx2.fillStyle = (() => { const p = dx2.createPattern(dt.c, 'repeat'); p.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, 0, 0])); return p; })(); dx2.fillRect(0, 0, N, N);
    dx2.globalCompositeOperation = 'destination-in'; dx2.imageSmoothingEnabled = true; dx2.drawImage(mc, 0, 0, N, N); dx2.globalCompositeOperation = 'source-over';
    x.drawImage(dc, 0, 0);
    // ruts and a darker line down the paths, the fire's ash
    { const e = x.createRadialGradient(N / 2, N / 2, N * 0.36, N / 2, N / 2, N * 0.5); e.addColorStop(0, 'rgba(52,58,30,0)'); e.addColorStop(1, 'rgba(52,58,30,1)'); x.fillStyle = e; x.fillRect(0, 0, N, N); }   // the edge one colour: the clamped texture streaks no further out
    x.lineCap = 'round'; for (const P of PATHS) for (const off of [-0.45, 0.45]) { x.strokeStyle = 'rgba(40,28,18,0.22)'; x.lineWidth = 0.22 * N / W; x.beginPath(); P.forEach((p, i) => { const px = (p[0] + off + W / 2) / W * N, pz = (p[1] + W / 2) / W * N; if (i) x.lineTo(px, pz); else x.moveTo(px, pz); }); x.stroke(); }
    { const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, 2.6 * N / W); g.addColorStop(0, 'rgba(20,16,14,0.85)'); g.addColorStop(0.5, 'rgba(40,34,30,0.5)'); g.addColorStop(1, 'rgba(40,34,30,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N); }
    x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.55; x.drawImage(vc, 0, 0, N, N); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = C.aniso; map.repeat.set(160 / W, 160 / W); map.offset.set(-(160 - W) / 2 / W, -(160 - W) / 2 / W); C.own.tex.add(map);
    const nm = new T.CanvasTexture(PAINT.turf().n); nm.wrapS = nm.wrapT = T.RepeatWrapping; nm.repeat.set(80, 80); nm.anisotropy = C.aniso; C.own.tex.add(nm);
    const g = new T.PlaneGeometry(160, 160, 160, 160); g.rotateX(-Math.PI / 2); const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, groundY(P.getX(i), P.getZ(i))); g.computeVertexNormals();
    const gm = new T.MeshStandardMaterial({ map, normalMap: nm, normalScale: new T.Vector2(1.1, 1.1), roughness: 0.97, color: 0xc8c0b4 }); gm.name = 'ground';
    const ground = own(new T.Mesh(g, gm)); ground.receiveShadow = true; ground.name = 'camp:ground'; env.add(ground);
  }
  // the rock face: a displaced sheet along a curve, leaning back as it rises, flat about the door; its top a strip of turf going back
  { const nu = 320, nv = 46, pos = [], col = [], uv = [], idx = [], X0 = -90, X1 = 90;
    const P = (x, v) => { const z0 = cliffZ(x), H = cliffH(x), y = -1.5 + v * (H + 1.5), k = Math.max(smooth(2.3, 4.6, Math.abs(x)), smooth(DOOR_H + 1.0, DOOR_H + 3.2, y));
      const d = ((fbm(x / 7 + 3, y / 5.5 + 3, 64, 261, 4) - 0.5) * 3.4 + (fbm(x / 2.1, y / 1.9, 64, 263, 3) - 0.5) * 0.9 + Math.sin(y * 1.25 + fbm(x / 6, 1, 64, 265, 2) * 4) * 0.22) * k;
      const lean = -0.14 * Math.max(0, y) * k - smooth(H - 3, H, y) * 1.2, flare = smooth(2.2, -1.0, y) * 1.6 * k;
      return [x, y, z0 + d + lean + flare + (1 - k) * 0.0, d]; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = lerp(X0, X1, i / nu), p = P(x, j / nv); pos.push(p[0], p[1], p[2]); uv.push(x / 11, p[1] / 11);
      const ao = clamp(0.55 + p[3] * 0.22, 0.3, 1.1) * (0.6 + 0.4 * smooth(-1.5, 3, p[1])); col.push(ao, ao, ao); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    // moss where the rock faces up
    { const N = g.attributes.normal, Cc = g.attributes.color; for (let i = 0; i < N.count; i++) { const up = smooth(0.25, 0.75, N.getY(i)); Cc.setXYZ(i, Cc.getX(i) * (1 - up * 0.45), Cc.getY(i) * (1 - up * 0.2), Cc.getZ(i) * (1 - up * 0.55)); } }
    const cm = new T.CanvasTexture(PAINT.cliff().c), cn = new T.CanvasTexture(PAINT.cliff().n); for (const t of [cm, cn]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = C.aniso; C.own.tex.add(t); } cm.colorSpace = T.SRGBColorSpace;
    const m = new T.MeshStandardMaterial({ map: cm, normalMap: cn, normalScale: new T.Vector2(1.2, 1.2), vertexColors: true, color: 0xb8b0a4, roughness: 0.95 }); m.name = 'cliff';
    const me = own(new T.Mesh(g, m)); me.castShadow = me.receiveShadow = true; me.name = 'camp:cliff'; env.add(me);
    // the top: turf going back from the edge
    const tp = [], ti = [], tu = []; for (let i = 0; i <= nu; i++) { const x = lerp(X0, X1, i / nu), p = P(x, 1); for (let k = 0; k <= 3; k++) { const back = [0, 2, 10, 140][k]; tp.push(x, p[1] + (k ? (fbm(x / 5, k, 64, 271, 2) - 0.5) * 1.2 + k * 0.3 + (k === 3 ? 6 : 0) : 0), p[2] - back); tu.push(x / 2, back / 2); } }
    for (let i = 0; i < nu; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1; ti.push(a, c, b, b, c, d); }
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3)); tg.setAttribute('uv', new T.Float32BufferAttribute(tu, 2)); tg.setIndex(ti); tg.computeVertexNormals();
    const tm = new T.MeshBasicMaterial({ color: 0x161a10, side: T.DoubleSide });   // (far, above the light: unlit) tm.name = 'cliffTop';
    const top = own(new T.Mesh(tg, tm)); top.receiveShadow = true; top.name = 'camp:cliffTop'; env.add(top);
    C.cliffTop = (x) => P(x, 1);
  }
  // the dungeon's door: the image-to-3D doorway (or one of dressed stone), the dark inside, torches either side, steps worn down into it
  const door = new T.Group(); door.name = 'camp:door'; env.add(door);
  let doorFx = { fires: [], glows: [], smoke: [], embers: [], lights: [] };
  function buildDoor() {
    for (const ch of [...door.children]) { door.remove(ch); ch.traverse(q => { if (q.geometry) q.geometry.dispose(); }); }
    const B = Builder(T), d = C.models.portal, z0 = CLIFF_Z;
    let hw = DOOR_W / 2 + 0.9, top = DOOR_H + 1.0;
    if (d) { const H = 6.2, wx = (d.box[3] - d.box[0]) * H, dz = (d.box[5] - d.box[2]) * H; B.add(modelGeo(T, d, true), C.portalMat, { p: [0, -0.12, z0 + dz * 0.32], s: H, uv: 'keep', us: [2, 2] }); hw = wx / 2; top = H;
      B.box(DOOR_W * 0.95, DOOR_H * 0.95, 0.1, M.dark, 0, DOOR_H * 0.48, z0 - 0.2, { r: 0.01 }); }
    else {
      for (const sd of [-1, 1]) { B.box(0.95, DOOR_H + 0.2, 1.3, M.ashlarDark, sd * (DOOR_W / 2 + 0.47), (DOOR_H + 0.2) / 2, z0 + 0.25, { r: 0.05 }); B.box(1.2, 0.35, 1.5, M.ashlarDark, sd * (DOOR_W / 2 + 0.47), 0.17, z0 + 0.3, { r: 0.04 }); }
      B.box(DOOR_W + 2.6, 1.0, 1.5, M.ashlarDark, 0, DOOR_H + 0.7, z0 + 0.3, { r: 0.08 }); B.box(DOOR_W + 3.0, 0.25, 1.65, M.ashlar, 0, DOOR_H + 1.32, z0 + 0.32, { r: 0.04 });
      B.box(DOOR_W, DOOR_H, 0.1, M.dark, 0, DOOR_H / 2, z0 - 0.6, { r: 0.01 });
      for (const sd of [-1, 1]) B.box(0.2, DOOR_H, 1.5, M.dark, sd * (DOOR_W / 2 + 0.05), DOOR_H / 2, z0, { r: 0.01 });
    }
    for (let i = 0; i < 3; i++) B.box(DOOR_W + 0.8 - i * 0.2, 0.16, 0.5, M.ashlar, 0, 0.08 - i * 0.0 + (2 - i) * 0.0, z0 + 2.0 - i * 0.45 + (d ? 0.4 : 0), { r: 0.03 });
    B.glow(0, 1.2, z0 - 1.0, 3.2, 0xff6a2a, 0.22);
    const sx = hw + 0.55;
    for (const sd of [-1, 1]) { if (S3) { try { const sc = adopt(T, C, S3.sconce()); if (sc.userData.flame) sc.userData.flame.visible = false; sc.scale.setScalar(1.6); sc.position.set(sd * sx, 0.5, z0 + 0.15); door.add(sc); sc.traverse(q => { if (q.isMesh) q.castShadow = true; });
          const lp = sc.userData.light ? sc.userData.light.clone().multiplyScalar(1.6).add(sc.position) : new T.Vector3(sd * sx, 3, z0 + 0.5); B.fire(lp.x, lp.y - 0.3, lp.z - 0.05, 0.32, 0.6, 1.1); B.glow(lp.x, lp.y - 0.1, lp.z, 2.2, 0xff9a40, 0.5); B.embers(lp.x, lp.y, lp.z, 0.3, 0.06); } catch (e) { console.warn('camp3d sconce: ' + (e && e.message || e)); } }
      else { B.box(0.12, 0.5, 0.12, M.iron, sd * sx, 2.6, z0 + 0.25); B.fire(sd * sx, 2.85, z0 + 0.3, 0.3, 0.55, 1); } }
    B.light(0, 3.0, z0 + 2.6, 0xff9a40, 0.9, 11, 9, 0.12);
    const r = mergePieces(T, B.pieces, false, 9); for (const m of r.meshes) { door.add(m); C.own.geo.add(m.geometry); }
    doorFx = B.fx; C.doorTop = top; C.doorHW = hw;
  }
  buildDoor();
  // trees round the clearing and along the top of the rock, boulders at the edges and the foot of the rock
  if (S3) {
    const R = rng(301), list = [];
    for (let i = 0; i < 70; i++) {
      const a = R() * 6.283, r = 26 + R() * 14, x = Math.cos(a) * r * 1.1, z = Math.sin(a) * r * 0.95 + 2;
      if (z < cliffZ(x) + 2.5) continue; if (z > 9 && Math.abs(x) < 22) continue;
      list.push({ kind: R() < 0.55 ? 'pine' : 'oak', x, y: groundY(x, z), z, scale: 2.0 + R() * 0.9, seed: 1 + i * 7 });
    }
    for (let i = 0; i < 26; i++) { const x = -75 + i * 5.8 + R() * 2, z = cliffZ(x), H = cliffH(x); list.push({ kind: 'pine', x, y: H + 0.3, z: z - 2.5 - R() * 5, scale: 2.2 + R() * 0.8, seed: 500 + i * 3 }); }
    for (const [x, z] of [[-24, 15], [24, 16], [-21, -3], [20.5, -2.5], [-18.5, -15], [16.5, -16.5]]) list.push({ kind: R() < 0.5 ? 'oak' : 'pine', x, y: groundY(x, z), z, scale: 2.1 + R() * 0.5, seed: 900 + Math.round(x * 3) });
    try { const tr = adopt(T, C, S3.trees(list, { leafK: 0.9 })); tr.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); tr.name = 'camp:trees'; env.add(tr); C.trees = tr; } catch (e) { console.warn('camp3d trees: ' + (e && e.message || e)); }
    const B = Builder(T), RB2 = rng(311);
    const rock = (x, z, r, seed, sy) => { try { const b = S3.boulder(r, seed), g = b.geometry.clone();   // (the game's mesh itself is left alone: its parts may be cached)
      B.add(g, M.rock, { p: [x, groundY(x, z) - r * 0.3, z], r: [RB2() * 0.5, RB2() * 6, RB2() * 0.5], s: [1, sy || 0.75, 1], uv: 'auto' }); } catch (e) { /* no boulder */ } };
    for (let i = 0; i < 22; i++) { const x = -32 + RB2() * 64; if (Math.abs(x) < 5.5) continue; rock(x, cliffZ(x) + 1.2 + RB2() * 2.2, 0.5 + RB2() * 1.1, 400 + i, 0.6 + RB2() * 0.4); }
    for (const [x, z, r] of [[-17.5, 5.5, 1.1], [18.5, 6.8, 1.3], [-16, -6, 0.8], [17.5, -12, 1.0], [-3.5, 13.5, 0.6], [6.0, 12.8, 0.7], [-20, 15, 1.4], [21, 15, 1.2], [9.5, -19, 0.7], [-9.8, -19.2, 0.6]]) rock(x, z, r, Math.round(x * 7 + z), 0.7);
    if (B.pieces.length) { const r = mergePieces(T, B.pieces, false, 11); for (const m of r.meshes) { env.add(m); C.own.geo.add(m.geometry); } }
  }
  // the campfire in the middle: a ring of stones, logs and flames, split-log benches round it, a woodpile, a cart by the path
  { const B = Builder(T);
    fireRing(B, M, 0, 0, 1.35, { light: 2.0, dist: 14, pri: 10 });
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78, r = 3.1; B.push(Math.cos(a) * r, 0, Math.sin(a) * r, -a + Math.PI / 2); log(B, M, [-0.95, 0.22, 0], [0.95, 0.22, 0], 0.2); B.box(1.9, 0.04, 0.3, M.fresh, 0, 0.43, 0, { r: 0.01 }); for (const sx of [-0.6, 0.6]) B.box(0.14, 0.24, 0.3, M.timber, sx, 0.1, 0, { r: 0.02 }); B.pop(); }
    for (const [x, z] of [[2.6, -2.2], [-2.4, 2.6]]) { B.cyl(0.26, 0.24, 0.45, M.bark, x, 0.22, z, { seg: 12 }); const t = new T.CircleGeometry(0.24, 12); t.rotateX(-Math.PI / 2); B.add(t, M.endgrain, { p: [x, 0.451, z], uv: 'keep' }); }
    // the spit over the fire
    for (const sd of [-1, 1]) { B.pole([sd * 0.9, 0, 0.05], [sd * 0.85, 1.15, 0.05], 0.035, M.timberDark, { seg: 6 }); B.pole([sd * 0.85, 1.1, 0.05], [sd * 0.7, 1.3, 0.05], 0.03, M.timberDark, { seg: 6 }); B.pole([sd * 0.85, 1.1, 0.05], [sd * 1.0, 1.3, 0.05], 0.03, M.timberDark, { seg: 6 }); }
    B.pole([-1.15, 1.12, 0.05], [1.15, 1.12, 0.05], 0.02, M.iron, { seg: 6 });
    // the woodpile and a cart at the front right, a chopping block with its axe
    woodpile(B, M, 8.6, 10.3, 0.5, 4, 1.2); B.push(10.6, 0, 8.6, -0.7);
    B.box(1.3, 0.08, 2.0, M.planks, 0, 0.62, 0, { r: 0.015 }); for (const sx of [-1, 1]) { B.box(0.06, 0.32, 2.0, M.planks, sx * 0.63, 0.82, 0, { r: 0.01 }); const wh = new T.CylinderGeometry(0.45, 0.45, 0.08, 18); wh.rotateZ(Math.PI / 2); B.add(wh, M.timberDark, { p: [sx * 0.74, 0.45, 0.25], uv: 'keep' }); B.cyl(0.08, 0.08, 0.14, M.iron, sx * 0.74, 0.45, 0.25, { rot: [0, 0, Math.PI / 2], seg: 8 }); }
    B.pole([-0.4, 0.62, 0.95], [-0.3, 0.05, 2.2], 0.04, M.timber); B.pole([0.4, 0.62, 0.95], [0.3, 0.05, 2.2], 0.04, M.timber); for (let i = 0; i < 3; i++) log(B, M, [-0.45 + i * 0.3, 0.8, -0.8], [-0.45 + i * 0.3, 0.8, 0.8], 0.1); B.pop();
    B.cyl(0.3, 0.32, 0.55, M.bark, 7.4, 0.27, 9.0, { seg: 12 }); { const t = new T.CircleGeometry(0.3, 12); t.rotateX(-Math.PI / 2); B.add(t, M.endgrain, { p: [7.4, 0.551, 9.0], uv: 'keep' }); }
    B.push(7.35, 0.56, 9.0, 0.6); B.box(0.16, 0.14, 0.03, M.iron, 0, 0.06, 0, { rot: [0, 0, 0.3], r: 0.005 }); B.pole([0.04, 0.1, 0], [0.42, 0.62, 0], 0.018, M.timber, { seg: 6 }); B.pop();
    // lanterns on posts along the path to the door
    for (const [x, z] of [[1.6, -8.5], [-1.4, -14.5], [2.0, 8.5]]) { B.box(0.14, 2.2, 0.14, M.timber, x, 1.1, z); B.box(0.5, 0.08, 0.08, M.timber, x + 0.2, 2.15, z); lantern(B, M, x + 0.42, 1.88, z, {}); }
    const r = mergePieces(T, B.pieces, false, 13); for (const m of r.meshes) { env.add(m); C.own.geo.add(m.geometry); }
    envFrom(B);
  }
  // the grass: blades where the ground is not trodden, thicker toward the edges of the clearing
  let grass = null;
  { const R = rng(401), MAXN = 40000, A = new Float32Array(MAXN * 4), Bv = new Float32Array(MAXN * 4); let n = 0, tries = 0;
    while (n < MAXN && tries++ < MAXN * 5) {
      const x = (R() - 0.5) * 84, z = (R() - 0.5) * 70 + 4, r = Math.hypot(x, z); if (r > 44) continue; if (z < cliffZ(x) + 0.8) continue;
      const d = dirtAt(x, z); if (d > 0.45 || R() < d * 2) continue; if (R() > 0.35 + smooth(8, 22, r) * 0.65) continue;
      let inPlot = false; for (const id of IDS) { const p = PLOTS[id], l = plotLocal(p, x, z); if (Math.abs(l[0]) < p.w / 2 - 0.1 && Math.abs(l[1]) < p.d / 2 - 0.1) { inPlot = true; break; } } if (inPlot) continue;
      const tall = smooth(10, 30, r);
      A[n * 4] = x; A[n * 4 + 1] = groundY(x, z) - 0.02; A[n * 4 + 2] = z; A[n * 4 + 3] = R();
      Bv[n * 4] = 0.14 + R() * (0.16 + tall * 0.3); Bv[n * 4 + 1] = 0.06 + R() * 0.05; Bv[n * 4 + 2] = R() * 6.283; Bv[n * 4 + 3] = (R() - 0.5) * 0.6; n++;
    }
    grass = Grass(T, C, A.slice(0, n * 4), Bv.slice(0, n * 4)); env.add(grass.mesh); C.own.geo.add(grass.mesh.geometry); C.own.mat.add(grass.mesh.material); grass.setFraction(Q.grass);
  }
  // soft dark pools under each plot's building (contact shading on every quality, shadows or not)
  const aoTex = new T.CanvasTexture(aoCanvas()); C.own.tex.add(aoTex);
  const aoMat = new T.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, color: 0x000000, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); C.own.mat.add(aoMat);
  const ringTex = new T.CanvasTexture(ringCanvas()); C.own.tex.add(ringTex);
  const ringMat = new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, color: 0xffd890, blending: T.AdditiveBlending, opacity: 0.9, fog: false }); C.own.mat.add(ringMat);
  const ringGeo = new T.PlaneGeometry(1, 1); ringGeo.rotateX(-Math.PI / 2); C.own.geo.add(ringGeo);
  const ring = new T.Mesh(ringGeo, ringMat); ring.visible = false; ring.renderOrder = 2; ring.name = 'camp:ring'; scene.add(ring);

  // ---------------------------------------------------------- the buildings
  const bld = {}; // id -> { level, tier, group, bounds, fx, pick, rising, ao }
  const pickGeo = new T.BoxGeometry(1, 1, 1); C.own.geo.add(pickGeo);
  const pickMat = new T.MeshBasicMaterial({ visible: false }); C.own.mat.add(pickMat);
  for (const id of IDS) {
    const p = PLOTS[id], g = new T.Group(); g.name = 'camp:' + id; g.position.set(p.x, 0, p.z); g.rotation.y = p.ry; scene.add(g); g.updateMatrixWorld(true);
    const ao = new T.Mesh(ringGeo, aoMat); ao.scale.set(p.w * 1.15, 1, p.d * 1.15); ao.position.y = 0.02; ao.renderOrder = 1; g.add(ao);
    const pk = new T.Mesh(pickGeo, pickMat); pk.userData.id = id; g.add(pk);
    bld[id] = { id, level: -1, tier: -1, group: g, holder: null, bounds: null, fx: null, pick: pk, ao, rising: null };
  }
  function freeGroup(h) { if (!h) return; if (h.parent) h.parent.remove(h); h.traverse(q => { if (q.geometry && q.geometry !== pickGeo && q.geometry !== ringGeo) { q.geometry.dispose(); C.own.geo.delete(q.geometry); } }); }
  // build one tier of a building -> { holder: Group, bounds: Box3 (local), fx, dyn: [{ o, order }] }
  function make(id, tier, level, rev) {
    const B = Builder(T), P = PLOTS[id];
    try { if (tier <= 0) plot(B, M, id, P); else BUILD[id][tier](B, M, C, level); } catch (e) { console.warn('camp3d ' + id + ' tier ' + tier + ': ' + (e && e.stack || e)); }
    const r = mergePieces(T, B.pieces, rev, IDS.indexOf(id) * 17 + tier), holder = new T.Group(); holder.name = 'camp:' + id + ':t' + tier;
    for (const m of r.meshes) { holder.add(m); C.own.geo.add(m.geometry); if (rev) m.castShadow = false; }
    const dyn = [];
    for (const w of B.dyn) { holder.add(w); w.traverse(q => { if (q.geometry) C.own.geo.add(q.geometry); }); const bb = new T.Box3().setFromObject(w); r.bounds.union(bb); dyn.push({ o: w, order: clamp((bb.min.y - r.bounds.min.y) / Math.max(1, r.bounds.max.y - r.bounds.min.y), 0, 0.95) }); }
    if (r.bounds.isEmpty()) r.bounds.set(new T.Vector3(-1, 0, -1), new T.Vector3(1, 1, 1));
    return { holder, bounds: r.bounds, fx: B.fx, dyn };
  }
  function place(b, made) {
    if (b.holder) freeGroup(b.holder);
    b.holder = made.holder; b.bounds = made.bounds; b.fx = made.fx; b.group.add(made.holder);
    const bb = made.bounds, P = PLOTS[b.id], x0 = Math.min(bb.min.x, -P.w / 2), x1 = Math.max(bb.max.x, P.w / 2), z0 = Math.min(bb.min.z, -P.d / 2), z1 = Math.max(bb.max.z, P.d / 2), h = Math.max(1.4, bb.max.y);
    b.pick.scale.set(x1 - x0, h, z1 - z0); b.pick.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    b.ao.scale.set((bb.max.x - bb.min.x) * 1.35 + 1, 1, (bb.max.z - bb.min.z) * 1.35 + 1); b.ao.position.set((bb.min.x + bb.max.x) / 2, 0.02, (bb.min.z + bb.max.z) / 2); b.ao.visible = b.tier > 0;
    b.group.updateMatrixWorld(true);
  }
  // ---------------------------------------------------------- the job: scaffolding, the pile, the hammer, the next tier rising
  let job = null; // { id, key, b, tierFrom, tierTo, scaf: Group, rise: made | null, hammer, prog, target, strikeT, hpos }
  function endJob(settle) {
    if (!job) return; const j = job; job = null;
    freeGroup(j.scaf); if (j.hammer) freeGroup(j.hammer); if (j.rise) freeGroup(j.rise.holder);
    if (j.b.holder) j.b.holder.visible = true; C.REV.value = 10;
    if (settle) dust(j.b, 1);
    fxDirty = true;
  }
  function startJob(id, level, progress) {
    const b = bld[id]; if (!b) return;
    const tFrom = tierOf(level), tTo = tierOf(Math.min(10, level + 1)), j = { id, key: id + ':' + level, b, tierFrom: tFrom, tierTo: tTo, prog: progress, target: progress, strikeT: 0, rise: null };
    if (tTo > tFrom) { j.rise = make(id, tTo, level + 1, true); b.group.add(j.rise.holder); if (b.holder) b.holder.visible = false; }
    const bb = (j.rise ? j.rise.bounds : b.bounds).clone(); if (j.rise && b.bounds) bb.union(b.bounds.clone().expandByScalar(0)); if (bb.max.y < 2) bb.max.y = 2;
    const SB = Builder(T); j.sc = scaffold(SB, M, bb); const r = mergePieces(T, SB.pieces, false, 21); j.scaf = new T.Group(); j.scaf.name = 'camp:scaffold';
    for (const m of r.meshes) { j.scaf.add(m); C.own.geo.add(m.geometry); } b.group.add(j.scaf);
    j.hammer = hammerGroup(T, M); j.hammer.traverse(q => { if (q.geometry) C.own.geo.add(q.geometry); }); b.group.add(j.hammer);
    job = j; fxDirty = true; applyRev(true);
  }
  function applyRev(force) {
    if (!job) return; const j = job; C.REV.value = j.rise ? j.prog : 10;
    if (j.rise) for (const d of j.rise.dyn) d.o.visible = j.prog >= d.order;
    if (force) fxDirty = true;
  }
  // a puff of dust round a building's foot (the job is done), or at a point (the hammer's blow)
  const tmpV = new T.Vector3();
  function dust(b, k) {
    const bb = b.bounds; if (!bb) return; const n = Math.round(70 * k * (calm ? 0.3 : 1) * Math.max(0.4, Q.parts)), R = Math.random;
    for (let i = 0; i < n; i++) {
      const side = i % 4, u = R(), lx = side < 2 ? lerp(bb.min.x, bb.max.x, u) : (side === 2 ? bb.min.x : bb.max.x), lz = side >= 2 ? lerp(bb.min.z, bb.max.z, u) : (side === 0 ? bb.min.z : bb.max.z);
      tmpV.set(lx, 0.2, lz).applyMatrix4(b.group.matrixWorld); const ox = lx - (bb.min.x + bb.max.x) / 2, oz = lz - (bb.min.z + bb.max.z) / 2, L = Math.hypot(ox, oz) || 1;
      const dir = new T.Vector3(ox / L, 0, oz / L).transformDirection(b.group.matrixWorld);
      smoke.spawn({ x: tmpV.x, y: tmpV.y + R() * 0.4, z: tmpV.z, vx: dir.x * (1 + R() * 1.6), vy: 0.3 + R() * 0.6, vz: dir.z * (1 + R() * 1.6), age: 0, life: 1.6 + R() * 1.6, s0: 0.5, s1: 2.2 + R() * 1.4, r: R() * 6, vr: (R() - 0.5), c: [0.5, 0.44, 0.36], a: 0.5, drag: 1.4, rise: 0.05, wk: 0.3, fin: 0.05, fout: 0.3 });
    }
  }
  // ---------------------------------------------------------- the effects: every building's fires, glows, smoke, embers and lights in world space
  let fxDirty = true; const emitters = [], lightAnchors = [];
  function collectFx() {
    fxDirty = false; const items = [], W = (b, p) => p.clone().applyMatrix4(b.group.matrixWorld);
    emitters.length = 0; lightAnchors.length = 0;
    const take = (fx, b, vis) => {
      if (!fx) return;
      for (const f of fx.fires) items.push({ p: b ? W(b, f.p) : f.p.clone(), kind: 0, w: f.w, h: f.h, k: vis ? f.k : 0, seed: Math.random() });
      for (const g of fx.glows) items.push({ p: b ? W(b, g.p) : g.p.clone(), kind: 1, s: g.s, col: g.col, k: vis ? g.k : 0, seed: Math.random() });
      if (!vis) return;
      for (const s of fx.smoke) emitters.push({ kind: 's', p: b ? W(b, s.p) : s.p.clone(), rate: s.rate, size: s.size, col: s.col || [0.36, 0.34, 0.33], warm: s.warm, rise: s.rise, acc: Math.random() });
      for (const e of fx.embers) emitters.push({ kind: 'e', p: b ? W(b, e.p) : e.p.clone(), rate: e.rate, spread: e.spread, acc: Math.random() });
      for (const l of fx.lights) lightAnchors.push({ p: b ? W(b, l.p) : l.p.clone(), col: l.col, k: l.k, dist: l.dist, pri: l.pri, flick: l.flick, ph: Math.random() * 10 });
    };
    take(envFx, null, true); take(doorFx, null, true);
    for (const id of IDS) { const b = bld[id]; const building = job && job.b === b && job.rise; take(b.fx, b, !building); if (building) take(job.rise.fx, b, job.prog > 0.9); }
    fires.set(items);
    lightAnchors.sort((a, b) => b.pri - a.pri);
    pool.forEach((s, i) => { const a = lightAnchors[i] || null; s.a = a; if (a) { s.l.position.copy(a.p); s.l.color.setHex(a.col); s.l.distance = a.dist; } else { s.l.intensity = 0; s.l.position.set(0, -50, 0); } });
  }
  // ---------------------------------------------------------- state
  const levels = {}; for (const id of IDS) levels[id] = 0;
  function setState(s) {
    if (disposed || !s) return;
    const L = s.levels || {}, jb = s.job && IDS.includes(s.job.id) ? s.job : null;
    // the job first: a different job (or none) ends the one under way
    const key = jb ? jb.id + ':' + (L[jb.id] !== undefined ? Math.round(+L[jb.id]) : levels[jb.id]) : null;
    if (job && job.key !== key) { const j = job, newLv = L[j.id] !== undefined ? Math.round(+L[j.id]) : levels[j.id]; endJob(tierOf(newLv) > j.tierFrom); }
    for (const id of IDS) {
      if (L[id] === undefined) continue; const lv = clamp(Math.round(+L[id] || 0), 0, 10); levels[id] = lv; const b = bld[id];
      if (b.level === lv) continue; const tier = tierOf(lv), changed = tier !== b.tier; b.level = lv; b.tier = tier;
      if (changed || !b.holder) { place(b, make(id, tier, lv, false)); fxDirty = true; }
    }
    if (jb && !job) startJob(jb.id, levels[jb.id], clamp(+jb.progress || 0, 0, 1));
    if (jb && job) job.target = clamp(+jb.progress || 0, 0, 1);
  }
  // models arriving after the build: the shrine and the door are made again with them
  loadModel('menhir', (d) => { if (disposed || !d) return; C.models.menhir = d; const b = bld.shrine; if (b.tier > 0) { place(b, make('shrine', b.tier, b.level, false)); if (job && job.id === 'shrine') { const j = job; endJob(false); startJob('shrine', levels.shrine, j.target); } fxDirty = true; } });
  loadModel('portal', (d) => { if (disposed || !d) return; C.models.portal = d; buildDoor(); fxDirty = true; });

  // ---------------------------------------------------------- the camera: fixed three-quarter view fitted to the canvas, a slow drift, a lean toward the selection
  const VDIR = new T.Vector3(0.3, 0.5, 0.81).normalize(), keyPts = [];
  for (const id of IDS) { const p = PLOTS[id]; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const w = plotWorld(p, a * p.w / 2, b * p.d / 2); keyPts.push(new T.Vector3(w[0], 0, w[1])); } keyPts.push(new T.Vector3(p.x, p.top, p.z)); const f = plotWorld(p, 0, p.d / 2 + 0.6); keyPts.push(new T.Vector3(f[0], 2.5, f[1])); }
  keyPts.push(new T.Vector3(0, 0, 6.5), new T.Vector3(-3, 6.5, CLIFF_Z), new T.Vector3(3, 6.5, CLIFF_Z));
  const view = { aspect: 0, target: new T.Vector3(0, 1, -3), dist: 60 }, cur = { target: new T.Vector3(), dist: 0 }, prj = new T.Vector3();
  function fitView(aspect) {
    view.aspect = aspect; cam.aspect = aspect; cam.fov = aspect < 0.8 ? 34 : 30; cam.updateProjectionMatrix();
    const tgt = new T.Vector3(0, 1, -3.2);
    const ext = (dist) => { cam.position.copy(tgt).addScaledVector(VDIR, dist); cam.lookAt(tgt); cam.updateMatrixWorld(true); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const k of keyPts) { prj.copy(k).project(cam); x0 = Math.min(x0, prj.x); x1 = Math.max(x1, prj.x); y0 = Math.min(y0, prj.y); y1 = Math.max(y1, prj.y); } return [x0, x1, y0, y1]; };
    let dist = 60;
    for (let it = 0; it < 3; it++) {
      let lo = 8, hi = 400; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, e = ext(m); if (e[1] - e[0] <= 1.84 && e[3] - e[2] <= 1.8) hi = m; else lo = m; } dist = hi;
      const e = ext(dist), cx = (e[0] + e[1]) / 2, cy = (e[2] + e[3]) / 2 - 0.02, hh = Math.tan(cam.fov * Math.PI / 360) * dist, ww = hh * aspect;
      const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      tgt.addScaledVector(right, cx * ww).addScaledVector(up, cy * hh);
    }
    view.target.copy(tgt); view.dist = dist; if (!cur.dist) { cur.target.copy(tgt); cur.dist = dist; }
  }
  let selected = null, Tm = 0, AT = 0;
  function placeCamera(dt) {
    let tgt = view.target, dist = view.dist;
    if (selected && bld[selected]) { const p = PLOTS[selected], b = bld[selected]; const hy = b.bounds ? Math.min(4, b.bounds.max.y * 0.4) : 1; tgt = view.target.clone().lerp(new T.Vector3(p.x, hy, p.z), 0.14); dist = view.dist * 0.95; }
    const k = calm ? 1 : 1 - Math.exp(-dt * 2.2); cur.target.lerp(tgt, k); cur.dist += (dist - cur.dist) * k;
    const yaw = calm ? 0 : Math.sin(AT * 0.11) * 0.03 + Math.sin(AT * 0.043) * 0.02, pitch = calm ? 0 : Math.sin(AT * 0.07) * 0.012;
    const d = VDIR.clone().applyAxisAngle(new T.Vector3(0, 1, 0), yaw); d.y += pitch; d.normalize();
    cam.position.copy(cur.target).addScaledVector(d, cur.dist); cam.lookAt(cur.target); cam.near = Math.max(0.5, cur.dist * 0.15); cam.far = cur.dist * 12 + 400; cam.updateProjectionMatrix();
  }

  // ---------------------------------------------------------- size
  let lastW = 0, lastH = 0, lastPr = 0;
  function resize() {
    if (disposed) return; const w = Math.max(1, Math.round(cv.clientWidth || cv.width || 300)), h = Math.max(1, Math.round(cv.clientHeight || cv.height || 150)), pr = Math.max(1, Math.min(Q.pr, window.devicePixelRatio || 1));
    if (w === lastW && h === lastH && pr === lastPr) return; lastW = w; lastH = h; lastPr = pr; R.setPixelRatio(pr); R.setSize(w, h, false); fitView(w / h);
    for (const pm of [smoke.mat, embers.mat]) pm.uniforms.uPx.value = h * pr / (2 * Math.tan(cam.fov * Math.PI / 360));
  }

  // ---------------------------------------------------------- a frame
  const cpu = { n: 0, sum: 0, max: 0 };
  let wind = 0.35;
  function frame(dt) {
    if (disposed) return;
    const t0 = performance.now(); dt = clamp(dt || 0, 0, 0.1); Tm += dt; const sk = calm ? 0.25 : 1; AT += dt * sk;
    resize();
    // the job: progress eases toward what the game says, the hammer swings on the scaffold, dust at each blow
    if (job) {
      const j = job; j.prog += (j.target - j.prog) * (1 - Math.exp(-dt * 3)); if (Math.abs(j.target - j.prog) < 1e-4) j.prog = j.target; applyRev(false);
      const bb = j.rise ? j.rise.bounds : j.b.bounds, sc = j.sc, hy = clamp(j.rise ? bb.min.y + (bb.max.y - bb.min.y) * j.prog : bb.max.y * 0.6, 0.6, sc.top), hx = lerp(sc.x0, sc.x1, 0.5 + 0.3 * Math.sin(Tm * 0.13)), hz = sc.z1 - 0.15;
      const ph = calm ? 0.3 : (Tm * 1.7) % 1, sw = calm ? 0.6 : (ph < 0.72 ? smooth(0, 0.72, ph) : 1 - smooth(0.72, 0.8, ph));
      j.hammer.position.set(hx, hy + 0.9, hz); j.hammer.rotation.set(-1.9 + sw * 2.2, 0, 0); j.hammer.visible = true;
      if (!calm) { const blow = Math.floor(Tm * 1.7); if (blow !== j.strikeT && ph > 0.76) { j.strikeT = blow; tmpV.set(hx, hy + 0.5, hz - 0.35).applyMatrix4(j.b.group.matrixWorld);
        for (let i = 0; i < Math.round(5 * Q.parts) + 1; i++) smoke.spawn({ x: tmpV.x, y: tmpV.y, z: tmpV.z, vx: (Math.random() - 0.5) * 0.8, vy: 0.2 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.8, age: 0, life: 0.9 + Math.random() * 0.7, s0: 0.15, s1: 0.8, r: Math.random() * 6, vr: 0.5, c: [0.55, 0.48, 0.4], a: 0.45, drag: 2, rise: 0, wk: 0.2, fin: 0.04, fout: 0.3 });
        for (let i = 0; i < 4; i++) embers.spawn({ x: tmpV.x, y: tmpV.y + 0.1, z: tmpV.z, vx: (Math.random() - 0.5) * 2.5, vy: 1 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 2.5, age: 0, life: 0.35 + Math.random() * 0.3, s0: 0.05, s1: 0.03, r: 0, c: [1, 0.85, 0.5], a: 1, drag: 0.5, rise: -6, wk: 0 }); } }
      if (j.rise && j.prog > 0.9 && !j.fxShown) { j.fxShown = true; fxDirty = true; }
    }
    if (fxDirty) collectFx();
    // the clocks of the shaders: fire, wind in the grass and trees, the banner, the windows' flicker
    C.FT.value += dt * (calm ? 0.35 : 1); C.GT.value += dt * (calm ? 0 : 1); C.WAVE.value += dt * (calm ? 0 : 1);
    if (S3 && !calm) try { S3.tick(Tm); } catch (e) { /* (an older m3d.js) */ }
    M.window.emissiveIntensity = 1.5 * (0.94 + 0.06 * Math.sin(Tm * 1.7) * Math.sin(Tm * 0.53));
    M.ember.emissiveIntensity = 2.2 * (0.85 + 0.15 * Math.sin(Tm * 2.3)); M.coal.emissiveIntensity = 0.9 * (0.8 + 0.2 * Math.sin(Tm * 1.3 + 1));
    for (const s of pool) { const a = s.a; if (!a) continue; const f = calm ? 1 : 1 + a.flick * (Math.sin(Tm * 9.1 + a.ph) * 0.5 + Math.sin(Tm * 23.7 + a.ph * 2) * 0.3 + Math.sin(Tm * 3.3 + a.ph) * 0.4) * 0.5; s.l.intensity = a.k * 22 * f; }
    // particles: smoke from chimneys and fires, embers from fires and forges
    wind = 0.35 + 0.15 * Math.sin(Tm * 0.1);
    for (const e of emitters) {
      if (e.kind === 's') { e.acc += dt * e.rate * 2.2 * Q.parts * (calm ? 0.35 : 1); while (e.acc >= 1) { e.acc -= 1; const R = Math.random;
          smoke.spawn({ x: e.p.x + (R() - 0.5) * 0.15, y: e.p.y, z: e.p.z + (R() - 0.5) * 0.15, vx: (R() - 0.5) * 0.15, vy: (calm ? 0.35 : 0.7) + R() * 0.35, vz: (R() - 0.5) * 0.15, age: 0, life: 6 + R() * 4, s0: 0.35 * e.size, s1: (2.4 + R() * 1.6) * e.size, r: R() * 6.28, vr: (R() - 0.5) * 0.3, c: e.col, a: 0.42, warm: e.warm || 0, drag: 0.25, rise: e.rise || 0.05, wk: calm ? 0.2 : 1, fin: 0.4, fout: 0.45 }); } }
      else if (!calm) { e.acc += dt * e.rate * 7 * Q.parts; while (e.acc >= 1) { e.acc -= 1; const R = Math.random;
          embers.spawn({ x: e.p.x + (R() - 0.5) * e.spread, y: e.p.y, z: e.p.z + (R() - 0.5) * e.spread, vx: (R() - 0.5) * 0.4, vy: 1.0 + R() * 1.6, vz: (R() - 0.5) * 0.4, age: 0, life: 1.2 + R() * 1.6, s0: 0.07 + R() * 0.05, s1: 0.03, r: 0, c: [1, 0.55 + R() * 0.3, 0.2], a: 1, drag: 0.6, rise: 0.4, wk: 1.5, flick: 1, fin: 0.05, fout: 0.4 }); } }
    }
    smoke.update(dt * (calm ? 0.5 : 1), wind); embers.update(dt, wind);
    // the selection ring
    if (selected && bld[selected]) { const b = bld[selected], bb = b.bounds, p = PLOTS[selected]; const r = Math.max(p.w, p.d) * 0.62 + 0.8; ring.visible = true; ring.position.set(p.x, groundY(p.x, p.z) + 0.05, p.z); ring.scale.set(r * 2, 1, r * 2); ring.material.opacity = calm ? 0.8 : 0.7 + 0.2 * Math.sin(Tm * 2.4); void bb; }
    else ring.visible = false;
    placeCamera(dt);
    if (R.getContext().isContextLost()) return;
    R.render(scene, cam);
    const c = performance.now() - t0; cpu.n++; cpu.sum += c; if (c > cpu.max) cpu.max = c;
  }

  // ---------------------------------------------------------- the loop
  function loop(now) { raf = 0; if (!running || disposed) return; const dt = last ? (now - last) / 1000 : 1 / 60; last = now; frame(dt); if (running && !disposed) raf = requestAnimationFrame(loop); }
  // ---------------------------------------------------------- picking
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const picks = IDS.map(id => bld[id].pick);

  const camp = {
    IDS, QUALITY,
    setState,
    pick(clientX, clientY) {
      if (disposed) return null; const r = cv.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return null;
      ndc.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); cam.updateMatrixWorld(true); ray.setFromCamera(ndc, cam);
      for (const p of picks) p.updateMatrixWorld(true);
      const hit = ray.intersectObjects(picks, false); if (!hit.length) return null;
      // the boxes are generous: of the buildings whose box the ray enters, the one whose own surface it meets first
      let best = null, bd = Infinity;
      for (const h of hit) { const b = bld[h.object.userData.id], parts = [b.holder]; if (job && job.b === b) { if (job.rise) parts.push(job.rise.holder); parts.push(job.scaf); }
        for (const g of parts) { if (!g || !g.visible) continue; const mh = ray.intersectObject(g, true); for (const m of mh) { if (!m.object.visible || m.object.material === pickMat) continue; if (m.distance < bd) { bd = m.distance; best = b.id; } break; } } }
      return best || hit[0].object.userData.id;
    },
    select(id) { selected = id && bld[id] ? id : null; },
    get selected() { return selected; },
    start() { if (running || disposed) return; running = true; last = 0; raf = requestAnimationFrame(loop); },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; },
    get running() { return running; },
    frame(dt) { frame(dt === undefined ? 1 / 60 : dt); },
    resize() { lastW = 0; resize(); },
    setQuality(q) {
      if (!QUALITY[q] || disposed || q === qName) return; const old = Q; qName = q; Q = QUALITY[q];
      if (old.shadows !== Q.shadows || old.shadowSize !== Q.shadowSize || old.soft !== Q.soft) setShadows();
      grass.setFraction(Q.grass); smoke.cap = Math.round(MAX_PARTS * Math.max(0.3, Q.parts)); embers.cap = Math.round(MAX_EMBERS * Math.max(0.3, Q.parts)); lastW = 0; resize();
    },
    get quality() { return qName; },
    setCalm(b) { calm = !!b; if (calm) embers.clear(); },
    get calm() { return calm; },
    info() {
      const ri = R.info, tiers = {}; for (const id of IDS) tiers[id] = bld[id].tier;
      return { drawCalls: ri.render.calls, triangles: ri.render.triangles, programs: ri.programs ? ri.programs.length : 0, geometries: ri.memory.geometries, textures: ri.memory.textures,
        tiers, levels: Object.assign({}, levels), job: job ? { id: job.id, progress: +job.prog.toFixed(3), rising: !!job.rise } : null, quality: qName, calm, running,
        pixelRatio: R.getPixelRatio(), size: [lastW, lastH], particles: { smoke: smoke.live, embers: embers.live }, fires: fires.count, lights: pool.filter(s => s.a).length,
        models: { menhir: !!C.models.menhir, portal: !!C.models.portal }, owned: { geometries: C.own.geo.size, materials: C.own.mat.size, textures: C.own.tex.size },
        cpuMs: { frames: cpu.n, avg: cpu.n ? +(cpu.sum / cpu.n).toFixed(2) : 0, max: +cpu.max.toFixed(2) } };
    },
    resetCpu() { cpu.n = 0; cpu.sum = 0; cpu.max = 0; },
    get renderer() { return R; }, get scene() { return scene; }, get camera() { return cam; },
    dispose(opt) {
      if (disposed) return; camp.stop(); disposed = true;
      if (job) { freeGroup(job.scaf); if (job.hammer) freeGroup(job.hammer); if (job.rise) freeGroup(job.rise.holder); job = null; }
      for (const id of IDS) freeGroup(bld[id].holder);
      scene.traverse(q => { if (q.geometry) C.own.geo.add(q.geometry); if (q.material) for (const m of [].concat(q.material)) C.own.mat.add(m); });
      fires.dispose(); smoke.dispose(); embers.dispose();
      for (const g of C.own.geo) try { g.dispose(); } catch (e) { /* ignore */ }
      for (const m of C.own.mat) { try { for (const k in m) { const v = m[k]; if (v && v.isTexture) C.own.tex.add(v); } m.dispose(); } catch (e) { /* ignore */ } }
      for (const t of C.own.tex) try { t.dispose(); } catch (e) { /* ignore */ }
      C.own.geo.clear(); C.own.mat.clear(); C.own.tex.clear();
      if (sun.shadow && sun.shadow.map) sun.shadow.map.dispose();
      scene.clear();
      try { R.renderLists.dispose(); } catch (e) { /* ignore */ }
      R.dispose(); if (opt && opt.loseContext) try { R.forceContextLoss(); } catch (e) { /* ignore */ }
    }
  };
  // the first state: every plot empty until the caller says otherwise
  setState({ levels: o.levels || {}, job: null });
  for (const id of IDS) if (bld[id].tier < 0) { bld[id].level = 0; bld[id].tier = 0; place(bld[id], make(id, 0, 0, false)); }
  resize();
  return camp;
}

window.DCCamp3D = { IDS, QUALITY, PLOTS, tierOf, available, create };
})();
