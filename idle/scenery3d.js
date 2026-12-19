/* ==========================================================================
   Depthcrawl Idle - scenery3d.js : the place each battle is fought in, in 3D
   --------------------------------------------------------------------------
   One classic script, one global: DCScenery3D. scene3d.js makes one manager for its scene and asks it
   for the region's diorama: a floor, a back wall, cave or horizon, the furnishings and plants round the
   battle line, the region's air (fog) and its lights. The pieces are the game's own (DC3D.scenery in
   m3d.js - the dungeon's stone and furnishings, the land's trees and boulders, the graveyard's tombs);
   this file only lays them out, and adds the few living touches the game keeps inline in its own
   renderer (grass, reeds, mist, still water, drifting motes, will-o'-wisps). It knows nothing of the
   game rules.

   DCScenery3D.REGIONS          { key: REGION } one entry per region of core.js (its BIOMES keys)
   DCScenery3D.QUALITY          { high, medium, low } how much is built at each level
   DCScenery3D.create(o)        -> manager | null (no DC3D.scenery: an older m3d.js)
       o = { scene: the THREE.Scene, quality: 'high'|'medium'|'low' }
   manager
     .setRegion(key)            frees the diorama shown and starts building key's, a few ms each frame
                                (a key with no REGION builds nothing: ready stays false)
     .setQuality(q)             rebuilds the diorama when the level builds it differently
     .ready                     true while a finished diorama is in the scene (scene3d then renders opaque)
     .key / .building           the region asked for / its build is under way
     .background                THREE.Color: what to clear to while ready (the region's air)
     .frame(dt, view, R)        builds a slice and animates; view = { camera, D0, e, cx } (scene3d's camera
                                fit: its distance and height over the battle line, its x), R the renderer
     .info()                    { key, ready, building, buildMs, maxStepMs, stepLog (ms of each build step), objects, lights, quality }
     .dispose()                 frees everything (the pooled lights go too)

   THE STAGE (world units = tiles; scene3d.js): the hero's feet at x 0, z 0.25; the party behind, x -1.82 .. -0.42,
   z -1.45 .. 0.22; the monster at x = monX (about 1.7 - 2.0); the camera level, looking 15 degrees down at the
   battle line from +z, 4.5 (desktop) to 22 (a phone held upright, full screen) units away and 1.2 - 6 up. It
   sees the floor from about z +1 (desktop) or +5 (tall phone) to the horizon, x about -5 .. +6 at z = -5.
   The lane - x -2.3 .. monX + 1.2, z -1.8 .. 0.9 - and everything between it and the camera stay clear:
   K.clear(x, z, r) says whether a spot is free of both.

   A REGION = {
     name,
     look: { fog: 0xRRGGBB  the air: fog and clear colour
             near, far       where the fog starts and is whole, in units past the battle line (the camera's
                             distance is added each frame, so it reads the same on every screen) }
     build: function* (K)    lays the diorama out with the kit below; `yield` after anything costly (a new
                             material is 10 - 50 ms: the build runs a slice a frame)
   }
   Adding a region = one entry in REGIONS with a build that calls the kit. See the ten below. When the build ends, the still
   pieces are joined by material, a step per material (so a region's arrival never holds one frame long).

   THE KIT K (one per build; everything it makes goes into the diorama and is freed with it)
     K.T, K.S                   THREE, DC3D.scenery
     K.q                        the QUALITY entry: { density 0..1, grass 0..1, shadows }
     K.n(count)                 count scaled by the density (at least 1 when count > 0)
     K.rng(seed)                -> () => 0..1, the same numbers for the same seed
     K.clear(x, z, r)           true when a thing of radius r at (x, z) stays out of the lane and the camera's way
     K.seen(x)                  false where no screen shows a small thing (|x| past 9.5): K.prop and K.sconce skip those themselves
     K.mat(theme, part, o)      DC3D.scenery.material + sharper filtering; o.tint [r,g,b] darkens or tints it
     K.add(obj, o)              into the diorama; o { cast (High casts shadows), receive (default true), at:[x,y,z], rot, scale,
                                merge: a Mesh that never moves, joined with the others of its material when the build ends }
     K.ground(o)                a floor: o { mat, x0, x1, z0, z1, step, height(x,z), ao(x,z) 0..1, uv:{ s scale, r turn },
                                vary (0..1: broad lighter and darker patches, so a tiled floor does not read as rows), seed } (mat with vc)
     K.wall(o)                  an upright face toward +z: o { mat, x0, x1, z, y0, h, ao(u, y) } (tile-sized texture)
     K.archWall(o)              the same with a pointed arch cut through and a passage behind it: o { ..., cx, w, ah, depth, steps,
                                inAo(u 0 far .. 1 mouth, y), end (a material: a wall where the passage turns; default black), open (no end:
                                the land shows through), side (the trim's and passage's material) }
     K.block(mat, x0,y0,z0, x1,y1,z1, ao)  a block of stone, texture in tiles; ao(x, y) its shading (default: dark at the foot)
     K.prop(kind, x, z, o)      a dungeon furnishing (DC3D.scenery.prop); o { rot, seed, scale, y, blob }
     K.sconce(x, z, o)          a wall torch on a wall facing +z (o.face turns it), its flame (o.flame size), its glow and (while one is free) a light
     K.light(x, y, z, col, intensity, distance, flicker)   one of the pooled point lights, or null when none is free
     K.trees(list, o) / K.boulder(r, seed, o) / K.graves(L) / K.bones()   the game's (DC3D.scenery)
     (a group with userData.idleJoin = true has its still parts joined by material when the build ends; K.prop and K.sconce set it)
     K.grass(o)                 the land's grass blades (one region, one tint): o { x0, x1, z0, z1, n, h:[lo,hi], w:[lo,hi], lean,
                                dens(x,z) 0..1, y(x,z) ground height, tint:[r,g,b], sun:[x,y,z], sunCol:[r,g,b] }
     K.water(o)                 still water: o { y, x0, x1, z0, z1, col, opacity (see-through), spec:[r,g,b], seed }
     K.mist(o)                  low drifting mist: o { y, x0, x1, z0, z1, col, opacity, layers }
     K.sky(o)                   a dome of sky round the camera: o { top, horizon, moon:[x,y,z] dir, moonCol }
     K.skyline(o)               the game's far tree line or hills: o { kind, col, seed, r, h, layer (0 nearest: several rings layer in the mist) }
     K.motes(o)                 drifting specks of dust or spores: o { n, x0, x1, z0, z1, y0, y1, col, size }
     K.shaft(o)                 a shaft of light falling from above: o { x, z, w, h, col, opacity, tilt }
     K.wisp(x, y, z, col)       a will-o'-wisp: a glow that bobs over the water, with a light while one is free
     K.roof(o)                  a surface facing down (a cave's roof, a ceiling): o { mat, x0, x1, z0, z1, step, y(x,z), ao(x,z,y), uv }
     K.rockFace(o)              an upright rough face toward +z: o { mat, x0, x1, y0, y1, z, dz(x,y) its bulge, step, ao(x,y,dz), uv }
     K.rockMat(o)               the land boulders' rock for a face or a roof (vertex shaded): o { color, bump }
     K.hang(o)                  hanging strands as crossed cards: o { kind 'moss'|'vine'|'root'|'weed', pts:[[x,y,z,len]], w, col, seed }
     K.boughs(group, o)         points on the boughs of a K.trees group (to hang moss from): o { n, y0, seed } -> [[x,y,z]]
     K.decals(o)                flat litter on the floor: o { kind 'litter'|'moss'|'sand'|'snow'|'stain'|'ash', n, x0..z1, s:[lo,hi], y, dens, col }
     K.furn(kind, x, z, o)      a furnishing of the game's houses (DC3D.scenery.furn: banner, armour, wrack, vase, tidol, ...): o { rot, scale, y, tint }
     K.column(mat, x, z, h, o)  the dungeon's fluted column in any stone, plinth and capital: o { r, base, cap, seed, ao(y) }
     K.ice(o) / K.icicles(list, mat)   glassy ice (o { col, glow, clear, spec, shine, vc }) / icicles [[x, y, z, len, r]], one mesh
     K.gear(o)                  a toothed wheel with spokes, axle along z: o { r, teeth, th, spokes, mat } -> Mesh (turn rotation.z)
     K.rails(o)                 a mine track along x: o { x0, x1, z, gauge, iron, wood }
     K.anvil(x, z, o) / K.forge(x, z, o)   the game's smithy pieces (v3Bench, ported): o { rot, scale, iron, wood, stone, light }
     K.caustics(o) / K.fall(o)  light thrown up by water on the floor under it / a thread of falling water or sand
     K.metal(o) / K.chain(x, y, z, len, mat)   worn metal (o { col, spec, shine, k }) / a hanging chain of links
     K.glowAt(x, y, z, size, col, opacity, fog)   a soft additive glow sprite
     K.anim(fn)                 fn(t, dt) every frame while the diorama shows. The diorama's matrices are worked out once when it is
                                shown: anything fn moves must call its own updateMatrixWorld(true) (K.prop, K.sconce, K.wisp do)
   ========================================================================== */
(function () {
'use strict';

const QUALITY = {
  high:   { name: 'High',   density: 1,    grass: 1,    shadows: true },
  medium: { name: 'Medium', density: 0.7,  grass: 0.6,  shadows: false },
  low:    { name: 'Low',    density: 0.45, grass: 0.35, shadows: false }
};
const LIGHTS = 4;          // pooled point lights, always in the scene: a region changing its count would rebuild every shader
const BUDGET = 7;          // ms of building a frame (one step may run over: a new material is made in one go)
const LANE = { x0: -2.3, x1: 3.2, z0: -1.8, z1: 0.9 };
const SEEN = 9.5;          // no screen shape shows a small thing further out than this to either side (a wide full screen reaches about 8)

// ------------------------------------------------------------------ small helpers
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ramp = (t, lo) => lo + (1 - lo) * Math.min(1, Math.max(0, t));
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// soft blobs on clear, tiling (mist)
function cloudTex(T, seed, col) {
  const N = 256, c = canvas(N, N), x = c.getContext('2d'), R = rng(seed);
  for (let i = 0; i < 60; i++) {
    const px = R() * N, py = R() * N, r = 20 + R() * 60, a = 0.05 + R() * 0.12;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
      g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2);
    }
  }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
function glowTex(T, inner, outer) {
  const c = canvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
// smooth value noise 0..1 on a 64-cell tiling lattice (the floors' large-scale variation, rock faces, drifts)
function vnoise(seed) {
  const R = rng(seed), t = new Float32Array(4096); for (let i = 0; i < 4096; i++) t[i] = R();
  const a = (i, j) => t[((i & 63) << 6) | (j & 63)];
  return (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    return (a(xi, zi) * (1 - sx) + a(xi + 1, zi) * sx) * (1 - sz) + (a(xi, zi + 1) * (1 - sx) + a(xi + 1, zi + 1) * sx) * sz; };
}
const fbm = (N, x, z) => N(x, z) * 0.55 + N(x * 2.1 + 17, z * 2.1 + 5) * 0.3 + N(x * 4.3 + 3, z * 4.3 + 29) * 0.15;
// hanging strands on clear, 128 x 512, the top of the strand at the picture's top: 'moss' (grey-green beards), 'vine' (a stem
// in leaves), 'root' (a hair root, forking), 'weed' (sea wrack: ribbons)
function strandTex(T, kind, seed) {
  const W = 128, H = 512, c = canvas(W, H), x = c.getContext('2d'), R = rng(seed);
  const wob = (y, ph, a) => Math.sin(y * 0.021 + ph) * a + Math.sin(y * 0.057 + ph * 2) * a * 0.35;
  if (kind === 'moss') {
    // (beards: tufts that start close together at the bough and spread and thin as they fall)
    for (let i = 0; i < 46; i++) {
      const x0 = 64 + (R() + R() + R() - 1.5) * 34, y0 = R() * R() * 60, len = (H - y0) * (0.3 + R() * 0.7), ph = R() * 6, g = 120 + R() * 60 | 0;
      x.strokeStyle = 'rgba(' + (g - 20) + ',' + g + ',' + (g - 45) + ',' + (0.55 + R() * 0.45) + ')'; x.lineWidth = 0.7 + R() * 1.3;
      const sp = (x0 - 64) * 0.012;
      x.beginPath(); x.moveTo(x0, y0); for (let y = 0; y < len; y += 8) x.lineTo(x0 + wob(y, ph, 3 + y * 0.025) + sp * y, y0 + y); x.stroke();
      for (let y = 24; y < len; y += 12 + R() * 16) { const bx = x0 + wob(y, ph, 3 + y * 0.025) + sp * y, l = 5 + R() * 12; x.lineWidth = 0.6; x.beginPath(); x.moveTo(bx, y0 + y); x.lineTo(bx + (R() - 0.5) * l, y0 + y + l); x.stroke(); }
    }
  } else if (kind === 'vine') {
    for (let s = 0; s < 3; s++) {
      const x0 = 30 + s * 34 + R() * 10, len = H * (0.6 + R() * 0.4), ph = R() * 6;
      x.strokeStyle = '#4a3a22'; x.lineWidth = 3; x.beginPath(); x.moveTo(x0, 0); for (let y = 0; y < len; y += 6) x.lineTo(x0 + wob(y, ph, 7), y); x.stroke();
      for (let y = 8; y < len - 6; y += 9 + R() * 7) {
        const bx = x0 + wob(y, ph, 7), side = R() < 0.5 ? -1 : 1, sz = 5 + R() * 6 * (1 - y / len * 0.5), gg = 70 + R() * 70 | 0;
        x.fillStyle = 'rgb(' + (gg * 0.45 | 0) + ',' + gg + ',' + (gg * 0.3 | 0) + ')';
        x.beginPath(); x.ellipse(bx + side * sz * 0.8, y + sz * 0.3, sz, sz * 0.5, side * 0.6, 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(bx + side * sz * 0.4, y + sz * 0.2, side * sz * 0.9, 1);
      }
    }
  } else if (kind === 'root') {
    const root = (x0, y0, w, len, ph, d) => {
      let px = x0, py = y0; x.lineCap = 'round';
      for (let y = 0; y < len; y += 6) { const nx = x0 + wob(y + y0, ph, 5 + d * 3), ny = y0 + y; x.strokeStyle = 'rgb(' + (70 + d * 8) + ',' + (52 + d * 5) + ',' + (36 + d * 3) + ')'; x.lineWidth = Math.max(0.7, w * (1 - y / len)); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny;
        if (d < 3 && R() < 0.06) root(nx, ny, w * 0.55, (len - y) * (0.4 + R() * 0.4), R() * 6, d + 1); }
    };
    for (let i = 0; i < 4; i++) root(24 + i * 26 + R() * 10, 0, 5 + R() * 4, H * (0.5 + R() * 0.5), R() * 6, 0);
  } else {   // weed
    for (let i = 0; i < 9; i++) {
      const x0 = 14 + R() * 100, len = H * (0.4 + R() * 0.6), ph = R() * 6, w = 4 + R() * 6, g = 60 + R() * 50 | 0;
      x.fillStyle = 'rgba(' + (g * 0.7 | 0) + ',' + g + ',' + (g * 0.35 | 0) + ',0.95)'; x.beginPath(); x.moveTo(x0 - w / 2, 0);
      for (let y = 0; y <= len; y += 8) x.lineTo(x0 + wob(y, ph, 9) - w / 2 * (1 - y / len * 0.7), y);
      for (let y = len; y >= 0; y -= 8) x.lineTo(x0 + wob(y, ph, 9) + w / 2 * (1 - y / len * 0.7), y);
      x.closePath(); x.fill();
    }
  }
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
}
// flat litter on the floor, a 2 x 2 atlas on clear: 'litter' (fallen leaves, twigs), 'moss' (moss and pebbles), 'sand' (drifted sand),
// 'snow' (blown snow and frost), 'stain' (dark wet patches, rubble grit), 'ash' (soot and coal grit)
function decalTex(T, kind, seed) {
  const N = 512, c = canvas(N, N), x = c.getContext('2d'), R = rng(seed);
  for (let q = 0; q < 4; q++) {
    const ox = (q & 1) * 256, oy = (q >> 1) * 256, cx = ox + 128, cy = oy + 128;
    x.save(); x.beginPath(); x.rect(ox, oy, 256, 256); x.clip();
    const blob = (r, col, n, a) => { for (let i = 0; i < n; i++) { const a2 = R() * 6.28, d = Math.sqrt(R()) * r, px = cx + Math.cos(a2) * d, py = cy + Math.sin(a2) * d, rr = 6 + R() * 26;
      const g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); } };
    if (kind === 'litter') {
      blob(90, '40,30,18', 30, 0.35);
      for (let i = 0; i < 90; i++) { const a2 = R() * 6.28, d = Math.sqrt(R()) * 100, px = cx + Math.cos(a2) * d, py = cy + Math.sin(a2) * d, s = 5 + R() * 8, h = R();
        x.fillStyle = h < 0.4 ? 'rgb(' + (110 + R() * 50 | 0) + ',' + (70 + R() * 30 | 0) + ',30)' : h < 0.75 ? 'rgb(' + (80 + R() * 30 | 0) + ',' + (60 + R() * 20 | 0) + ',28)' : 'rgb(' + (60 + R() * 30 | 0) + ',' + (80 + R() * 30 | 0) + ',34)';
        x.save(); x.translate(px, py); x.rotate(R() * 6.28); x.beginPath(); x.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); x.restore(); }
      x.strokeStyle = 'rgba(70,50,30,0.9)'; for (let i = 0; i < 6; i++) { const px = cx + (R() - 0.5) * 160, py = cy + (R() - 0.5) * 160, a2 = R() * 6.28, l = 20 + R() * 40; x.lineWidth = 1 + R() * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a2) * l, py + Math.sin(a2) * l); x.stroke(); }
    } else if (kind === 'moss') {
      blob(80, '52,78,30', 40, 0.55); blob(60, '86,110,44', 18, 0.45);
      for (let i = 0; i < 26; i++) { const px = cx + (R() - 0.5) * 170, py = cy + (R() - 0.5) * 170, r = 2 + R() * 5, g = 90 + R() * 50 | 0; x.fillStyle = 'rgb(' + g + ',' + (g - 6) + ',' + (g - 14) + ')'; x.beginPath(); x.ellipse(px, py, r, r * 0.7, R() * 3, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgba(0,0,0,0.35)'; x.beginPath(); x.ellipse(px + 1, py + r * 0.5, r, r * 0.4, 0, 0, Math.PI * 2); x.fill(); }
    } else if (kind === 'sand') {
      blob(100, '214,180,124', 46, 0.5);
      x.strokeStyle = 'rgba(150,118,74,0.35)'; for (let i = 0; i < 12; i++) { const py = oy + 40 + i * 15 + R() * 6; x.lineWidth = 1.5; x.beginPath(); for (let px = ox + 30; px < ox + 226; px += 6) x.lineTo(px, py + Math.sin(px * 0.05 + i) * 4); x.stroke(); }
      x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(cx, cy, 30, cx, cy, 124); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(ox, oy, 256, 256); x.globalCompositeOperation = 'source-over';
    } else if (kind === 'snow') {
      blob(100, '236,244,255', 50, 0.6); blob(70, '200,220,240', 14, 0.35);
    } else if (kind === 'ash') {
      blob(90, '20,16,14', 40, 0.5);
      for (let i = 0; i < 60; i++) { const px = cx + (R() - 0.5) * 180, py = cy + (R() - 0.5) * 180, r = 1 + R() * 3; x.fillStyle = R() < 0.15 ? 'rgba(120,60,20,0.8)' : 'rgba(10,8,8,0.9)'; x.fillRect(px, py, r, r); }
    } else {   // stain
      blob(90, '18,16,12', 36, 0.42);
      for (let i = 0; i < 50; i++) { const px = cx + (R() - 0.5) * 180, py = cy + (R() - 0.5) * 180, r = 1 + R() * 4, g = 70 + R() * 60 | 0; x.fillStyle = 'rgb(' + g + ',' + (g - 4) + ',' + (g - 10) + ')'; x.fillRect(px, py, r, r * 0.8); }
    }
    x.restore();
  }
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}
// ice: pale blue with milky veins, trapped bubbles and cracks (its own grey is the bump)
function iceTex(T, seed) {
  const N = 256, c = canvas(N, N), x = c.getContext('2d'), R = rng(seed), nz = vnoise(seed + 5), im = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N * 8, v = j / N * 8, n = fbm(nz, u, v), s = Math.abs(Math.sin((u + v * 0.3 + n * 3) * 2.1)), k = 0.55 + n * 0.35 + (s > 0.93 ? 0.2 : 0);
    const o = (j * N + i) * 4; im.data[o] = 150 * k + 40; im.data[o + 1] = 200 * k + 30; im.data[o + 2] = 235 * k + 20; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  x.strokeStyle = 'rgba(240,250,255,0.55)'; for (let i = 0; i < 14; i++) { let px = R() * N, py = R() * N; x.lineWidth = 0.6 + R(); x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += (R() - 0.5) * 50; py += (R() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); }
  for (let i = 0; i < 90; i++) { const px = R() * N, py = R() * N, r = 0.8 + R() * 2.4; x.fillStyle = 'rgba(255,255,255,' + (0.3 + R() * 0.4) + ')'; x.beginPath(); x.arc(px, py, r, 0, 6.28); x.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
// light through moving water, bright on clear: the brightest where cells of a tiling pattern meet (caustics)
function causticTex(T, seed) {
  const N = 256, c = canvas(N, N), x = c.getContext('2d'), R = rng(seed), P = [], im = x.createImageData(N, N);
  for (let i = 0; i < 14; i++) P.push([R() * N, R() * N]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let d1 = 1e9, d2 = 1e9;
    for (const p of P) { let dx = Math.abs(i - p[0]), dy = Math.abs(j - p[1]); if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy; const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    const e = Math.sqrt(d2) - Math.sqrt(d1), k = Math.max(0, 1 - e / 9) ** 2.2, o = (j * N + i) * 4;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = k * 255;
  }
  x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// a circle of power on the floor: rings and runes in white on clear (tinted by its material)
function circleTex(T, seed) {
  const N = 512, c = canvas(N, N), x = c.getContext('2d'), R = rng(seed), m = N / 2;
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 10;
  for (const [r, w] of [[240, 5], [222, 2], [160, 3], [148, 1.5], [70, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(m, m, r, 0, 6.2832); x.stroke(); }
  x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 5; i++) { const a = i * 4 * Math.PI / 5 - Math.PI / 2; x.lineTo(m + Math.cos(a) * 222, m + Math.sin(a) * 222); } x.stroke();
  x.font = 'bold 22px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const glyph = () => { x.beginPath(); for (let k = 0; k < 3; k++) { const a = R() * 6.28, b = R() * 6.28; x.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); x.lineTo(Math.cos(b) * 8, Math.sin(b) * 8); } x.stroke(); };
  x.lineWidth = 2;
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; x.save(); x.translate(m + Math.cos(a) * 191, m + Math.sin(a) * 191); x.rotate(a + Math.PI / 2); glyph(); x.restore(); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; x.save(); x.translate(m + Math.cos(a) * 110, m + Math.sin(a) * 110); x.rotate(a); glyph(); x.restore(); }
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}
// ripples for still water: a normal map from wrapped value noise (made here in a few ms, not the game's swamp water picture)
function rippleTex(T, seed) {
  const N = 128, c = canvas(N, N), x = c.getContext('2d'), im = x.createImageData(N, N), nz = vnoise(seed), h = new Float32Array(N * N);
  const P = 8;   // (the noise wraps every 8 lattice cells: 128 px = 8 cells, so the picture tiles)
  const wn = (u, v) => { const a = nz(u, v), b = nz(u - P, v), cc = nz(u, v - P), d = nz(u - P, v - P), fu = u / P, fv = v / P; return (a * (1 - fu) + b * fu) * (1 - fv) + (cc * (1 - fu) + d * fu) * fv; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N * P, v = j / N * P; h[j * N + i] = wn(u, v) * 0.7 + wn((u * 2) % P, (v * 2) % P) * 0.3; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = (h[j * N + (i + 1) % N] - h[j * N + (i + N - 1) % N]) * 6, dy = (h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i]) * 6, l = Math.hypot(dx, dy, 1), o = (j * N + i) * 4;
    im.data[o] = (-dx / l * 0.5 + 0.5) * 255; im.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// falling water: bright streaks running down on clear, tiling up and down
function fallTex(T, seed) {
  const W = 64, H = 256, c = canvas(W, H), x = c.getContext('2d'), R = rng(seed);
  for (let i = 0; i < 40; i++) { const px = 8 + R() * 48, w = 1 + R() * 3, a = 0.15 + R() * 0.5, y0 = R() * H, l = 40 + R() * 180;
    for (const oy of [-H, 0, H]) { const g = x.createLinearGradient(0, y0 + oy, 0, y0 + oy + l); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px, y0 + oy, w, l); } }
  const g2 = x.createLinearGradient(0, 0, W, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.2, 'rgba(0,0,0,0)'); g2.addColorStop(0.8, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = g2; x.fillRect(0, 0, W, H);
  const t = new T.CanvasTexture(c); t.wrapT = T.RepeatWrapping; return t;
}
// vertex colours (ambient occlusion) from a function of the vertex position
function aoAttr(T, geo, fn) {
  const P = geo.attributes.position, a = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const v = fn(P.getX(i), P.getY(i), P.getZ(i)); a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = v; }
  geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo;
}

// static stone of one material in one mesh: world-space positions, normals, uvs and shading joined (indexed or not)
function mergeMeshes(T, list) {
  const parts = [], N3 = new T.Matrix3(); let nv = 0, ni = 0;
  for (const m of list) {
    m.updateMatrixWorld(true); const g = m.geometry, P = g.attributes.position;
    parts.push(m); nv += P.count; ni += g.index ? g.index.count : P.count;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = new Uint32Array(ni), V = new T.Vector3();
  let ov = 0, oi = 0;
  for (const m of parts) {
    const g = m.geometry, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color; N3.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pos.set([V.x, V.y, V.z], (ov + i) * 3);
      if (Nn) { V.fromBufferAttribute(Nn, i).applyMatrix3(N3).normalize(); nor.set([V.x, V.y, V.z], (ov + i) * 3); }
      if (U) { uv[(ov + i) * 2] = U.getX(i); uv[(ov + i) * 2 + 1] = U.getY(i); }
      const c = C ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1]; col.set(c, (ov + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.getX(i) + ov; else for (let i = 0; i < P.count; i++) idx[oi++] = i + ov;
    ov += P.count; g.dispose(); if (m.parent) m.parent.remove(m);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  const out = new T.Mesh(g, parts[0].material); out.castShadow = parts[0].castShadow; out.receiveShadow = parts[0].receiveShadow; out.name = 'idle:stone'; return out;
}

// ------------------------------------------------------------------ the regions
const REGIONS = {};

/* The Dungeon - rat-gnawed halls beneath the keep: a torch-lit hall of the game's dungeon stone, pilasters along the back wall, an
   arched way on into the dark, barrels, crates and sacks of the stores, bones in the corners, a brazier, dust in the torchlight */
REGIONS.dungeon = {
  name: 'The Dungeon',
  look: { fog: 0x0a0806, near: 3, far: 15 },
  build: function* (K) {
    const R = K.rng(11), ZW = -4.6, H = 13;   // (the wall rises out of sight into the dark of the vault, even on a tall phone)
    const floor = K.mat('dungeon', 'floor', { vc: true, tint: [0.56, 0.52, 0.48] }); yield;
    const wall = K.mat('dungeon', 'wall', { vc: true, tint: [0.42, 0.39, 0.36] }); yield;
    const wall2 = K.mat('dungeon', 'wall2', { vc: true, tint: [0.42, 0.39, 0.36] }); yield;
    const trim = K.mat('dungeon', 'trim', { vc: true, tint: [0.5, 0.48, 0.46] }); yield;
    // where the torches hang: their light pooled on the stone round them (baked into its shading)
    const TORCH = [-1.05, 2.6, 8.5, -5.7, 15.3, -12.5], TY = 1.75;
    const pool = (x, y) => { let k = 0; for (const t of TORCH) { const d2 = (x - t) * (x - t) + (y - TY) * (y - TY) * 1.4; k += Math.exp(-d2 / 1.6); } return k; };
    yield;
    // the floor, darker where it meets the wall
    K.ground({ mat: floor, x0: -26, x1: 28, z0: ZW, z1: 24, step: 0.5, ao: (x, z) => ramp((z - ZW) / 0.9, 0.42) * (0.75 + 0.6 * pool(x, TY + (z - ZW) * 0.8)) });
    yield;
    // the back wall: dressed stone, one stretch in four of the second stone, falling to dark toward the vault; an arch on into the dark
    const AO = (u, y, x) => ramp(y / 0.2, 0.5) * (0.5 * Math.max(0.02, 1 - Math.max(0, y - 0.8) / 4.6) ** 2 + 1.1 * pool(x, y));
    yield;
    // (the lower wall to the cornice; the way on is a passage running back into the dark to a torch where it turns)
    const YB = 3.6, PIL = []; for (let x = -24; x <= 26; x += 3.4) if (!(Math.abs(x - 1) < 1.2)) PIL.push(x);
    const way = (u) => Math.min(1, 0.07 + 0.72 * u ** 1.8 + 0.5 * Math.exp(-((u - 0.1) ** 2) / 0.01));
    for (let x = -26; x < 28; x += 2) {
      const m = R() < 0.3 ? wall2 : wall;
      if (x === 0) K.archWall({ mat: m, x0: x, x1: x + 2, z: ZW, h: YB, cx: x + 1, w: 1.25, ah: 2.15, depth: 6.5, steps: 16, inAo: way, end: wall, ao: AO, side: trim });
      else K.wall({ mat: m, x0: x, x1: x + 2, z: ZW, h: YB, ao: AO });
    }
    yield;
    // above the cornice: a blind arch in every bay between the pilasters, plain wall beyond them, all rising into the dark of the vault
    const UP = (u, y, x) => AO(u, y + YB, x);
    K.wall({ mat: wall, x0: -26, x1: PIL[0] - 0.2, z: ZW, y0: YB, h: H - YB, ao: (u, y, x) => UP(u, y, x) });
    K.wall({ mat: wall, x0: PIL[PIL.length - 1] + 0.2, x1: 28, z: ZW, y0: YB, h: H - YB, ao: (u, y, x) => UP(u, y, x) });
    for (let i = 0; i + 1 < PIL.length; i++) {
      const a = PIL[i] + 0.2, b = PIL[i + 1] - 0.2, cx = (PIL[i] + PIL[i + 1]) / 2;
      if (!K.seen(cx)) { K.wall({ mat: wall, x0: a, x1: b, z: ZW, y0: YB, h: H - YB, ao: UP }); continue; }
      K.archWall({ mat: i % 3 === 1 ? wall2 : wall, x0: a, x1: b, z: ZW, y0: YB, h: H - YB, cx, w: 1.5, ah: 3.1, depth: 0.42, inAo: (u) => 0.3 + 0.45 * u, end: wall2, ao: UP, side: trim });
      if (i % 2) yield;
    }
    K.block(trim, -26, YB - 0.12, ZW, 28, YB + 0.1, ZW + 0.2, (x, y) => AO(0, y, x) * 1.15);
    yield;
    // a plinth along its foot, and pilasters with their footings and capitals
    const BA = (x, y) => AO(0, y, x) * 1.1;
    K.block(trim, -26, 0, ZW, 28, 0.12, ZW + 0.07, BA);
    for (let x = -24; x <= 26; x += 3.4) {
      if (Math.abs(x - 1) < 1.2) continue;
      K.block(trim, x - 0.22, 0, ZW, x + 0.22, H, ZW + 0.2, BA);
      K.block(trim, x - 0.28, 0, ZW, x + 0.28, 0.2, ZW + 0.26, BA);
      K.block(trim, x - 0.27, 2.9, ZW, x + 0.27, 3.02, ZW + 0.25, BA);
    }
    yield;
    // torches between the pilasters, the nearest ones lit
    for (const x of TORCH) K.sconce(x, ZW + 0.005, { y: 0.15, light: x > -2 && x < 3 }); yield;
    K.sconce(1 - 0.625 + 0.015, ZW - 5.5, { y: -0.45, face: Math.PI / 2, flame: 1.4 });   // (the far torch down the passage)
    yield;
    // the stores and the litter of the hall, back by the wall and out to the sides
    const props = [
      ['barrel', -8.2, -4.05, 0], ['barrel', -7.75, -3.7, 1], ['barrel', -8.6, -3.55, 2], ['crate', 4.9, -3.95, 0.2], ['crate', 5.6, -3.7, -0.3],
      ['sacks', 6.5, -3.95, 0.4], ['rack', -1.6, -4.15, 0], ['bench', 2.9, -4.2, 0], ['skulls', -3.4, -2.6, 0], ['heap', 8.4, -2.7, 0],
      ['column', -10.5, -2.9, 0], ['brazier', 4.2, -2.35, 0], ['moss', -4.6, -3.7, 0], ['puddle', 1.0, -3.1, 0], ['drip', 1.0, -3.1, 0],
      ['barrel', 12.6, -3.9, 3], ['crate', -13.2, -3.8, 0.6], ['rubble', -5.6, -2.4, 0], ['rubble', 9.6, -1.6, 0], ['skulls', 11.2, -2.2, 0],
      ['sacks', -11.6, -3.9, 1.2], ['crate', 13.9, -3.6, -0.5], ['moss', 7.4, -3.9, 0], ['barrel', -4.4, -1.6, 4], ['chains', 2.8, -3.9, 0.1]
    ];
    const keep = K.n(props.length);
    for (let i = 0; i < props.length; i++) {
      const [k, x, z, r] = props[i];
      if (i >= keep && !['rack', 'brazier', 'skulls'].includes(k)) continue;
      if (!K.clear(x, z, 0.5)) continue;
      K.prop(k, x, z, { rot: r, seed: i * 7 + 3, blob: k === 'barrel' ? 0.2 : k === 'crate' ? 0.28 : k === 'sacks' ? 0.3 : 0 });
      yield;
    }
    yield;
    // bones against the wall, a few candles guttering by them
    const B = K.bones(); yield;
    for (let i = 0; i < K.n(8); i++) { const x = -8 + R() * 17; if (!K.clear(x, ZW + 0.3, 0.3)) continue; B.heap(x, ZW + 0.32, 0, 40 + i); }
    B.candles(-2.6, ZW + 0.35, 0, 7).candles(9.1, ZW + 0.4, 0, 9);
    K.add(B.build(), { cast: false });
    yield;
    // dust hanging in the torchlight
    K.motes({ n: K.n(160), x0: -7, x1: 9, z0: -4.4, z1: 1.5, y0: 0.1, y1: 2.6, col: 0xffd8a8, size: 0.035 });
  }
};

/* The Wildwood - root-choked caverns full of teeth: a wood grown on a cavern's floor. Great oaks and firs stand with their trunks going
   up into the dark, ivy and moss trailing from their boughs; behind them a rough face of mossy rock; far overhead the cavern's roof, lost
   in shadow, with the roots of the forest above hanging out of it; shafts of daylight fall through rents in it. Leaf litter, moss and
   stones on the earth, grass and spores drifting in the light */
REGIONS.beast = {
  name: 'The Wildwood',
  look: { fog: 0x0c140c, near: 4, far: 20 },
  build: function* (K) {
    const R = K.rng(23), ZB = -5.6, N = vnoise(29);
    const RY = (x, z) => 10.6 + 2.4 * fbm(N, x * 0.17 + 40, z * 0.17) + Math.max(0, z) * 0.1;   // the roof, high over everything
    const hgt = (x, z) => z < ZB + 1.6 ? (ZB + 1.6 - z) * 0.28 : 0;                              // (the earth banks up against the rock)
    const dirt = K.mat('dgForest', 'floor', { vc: true, tint: [0.62, 0.64, 0.54] }); yield;
    const rock = K.rockMat({ color: '#6a6e5a' }); yield;
    // the floor of the clearing: the earth turned and scaled so it never reads as rows, in broad lighter and darker patches
    K.ground({ mat: dirt, x0: -26, x1: 28, z0: -10, z1: 24, step: 0.5, height: hgt, uv: { s: 0.55, r: 0.45 }, vary: 0.32, seed: 31, ao: (x, z) => ramp((z - ZB) / 1.8, 0.4) });
    yield;
    // the rock face behind the wood, bulging and hollowed, leaning back as it climbs into the dark
    K.rockFace({ mat: rock, x0: -26, x1: 28, y0: -0.6, y1: 14, z: ZB, step: 0.45, uv: 0.55,
      dz: (x, y) => (fbm(N, x * 0.33, y * 0.33) - 0.5) * 1.8 + (fbm(N, x * 1.2 + 40, y * 1.2) - 0.5) * 0.45 - y * 0.09,
      ao: (x, y, d) => ramp((y + 0.5) / 0.8, 0.45) * Math.max(0.06, 1 - y / 11) ** 1.2 * Math.min(1.2, 0.72 + d * 0.5) });
    yield;
    // the cavern's roof, far up, and the forest's roots hanging out of it
    K.roof({ mat: rock, x0: -26, x1: 28, z0: ZB - 1.5, z1: 18, step: 0.9, uv: 0.45, y: RY, ao: (x, z) => 0.2 + 0.12 * fbm(N, x * 0.4, z * 0.4) });
    yield;
    const roots = [];
    for (let i = 0; i < K.n(80); i++) { const x = -10 + R() * 22, z = ZB + 0.4 + R() * 11; roots.push([x, RY(x, z) + 0.1, z, 1.6 + R() * R() * 3.6]); }
    K.hang({ kind: 'root', pts: roots, w: 0.8, col: [0.62, 0.55, 0.48], seed: 7 }); yield;
    yield;
    // ivy curtains over the rock face
    const ivy = [];
    for (let i = 0; i < K.n(34); i++) { const x = -12 + R() * 25, y = 2.2 + R() * 5; ivy.push([x, y, ZB + 0.55 + R() * 0.3, 1.2 + R() * 2.4]); }
    K.hang({ kind: 'vine', pts: ivy, w: 0.6, col: [0.7, 0.85, 0.6], seed: 11 }); yield;
    yield;
    // the great trees: their trunks go up out of sight, their crowns fill the dark under the roof
    const big = [
      { kind: 'oak', x: -3.0, z: -4.4, scale: 2.9, seed: 31 }, { kind: 'oak', x: 4.9, z: -4.6, scale: 3.1, seed: 32 }, { kind: 'pine', x: 9.4, z: -3.9, scale: 2.7, seed: 33 },
      { kind: 'oak', x: -8.4, z: -3.8, scale: 2.8, seed: 34 }, { kind: 'oak', x: 13.6, z: -3.3, scale: 2.9, seed: 35 }, { kind: 'pine', x: -13.2, z: -3.5, scale: 2.5, seed: 36 },
      { kind: 'oak', x: 0.9, z: -5.0, scale: 2.4, seed: 37 }
    ].filter((t, i) => i < K.n(7) && K.clear(t.x, t.z, 1));
    const bg = K.trees(big, { tint: [0.3, 0.4, 0.3], bark: [0.5, 0.47, 0.43], leafK: 0.62 }); yield;
    const tops = K.boughs(bg, { n: K.n(70), y0: 3.2, seed: 41 });
    K.add(bg, { cast: true });
    yield;
    // smaller trees crowding the sides, their crowns low enough for a wide screen to see
    const trees = [
      { kind: 'oak', x: -6.4, z: -2.9, scale: 1.3, seed: 11 }, { kind: 'oak', x: 7.4, z: -3.0, scale: 1.45, seed: 12 }, { kind: 'pine', x: -10.4, z: -2.6, scale: 1.2, seed: 13 },
      { kind: 'oak', x: 11.2, z: -2.2, scale: 1.3, seed: 14 }, { kind: 'oak', x: -14.5, z: -1.6, scale: 1.4, seed: 17 }, { kind: 'pine', x: 15.6, z: -1.8, scale: 1.3, seed: 18 },
      { kind: 'oak', x: -5.4, z: 0.9, scale: 1.15, seed: 19 }
    ].filter((t, i) => i < K.n(7) && K.clear(t.x, t.z, 0.9));
    K.add(K.trees(trees, { tint: [0.78, 0.86, 0.72], bark: [0.8, 0.74, 0.66] }), { cast: true }); yield;
    yield;
    // moss and ivy trailing from the great boughs (never low over the battle)
    const trail = [];
    for (const [x, y, z] of tops) { let len = 0.6 + R() * 1.8; if (!K.clear(x, z, 0.3)) len = Math.min(len, y - 2.6); if (len > 0.3) trail.push([x, y, z, len]); }
    K.hang({ kind: 'vine', pts: trail.filter((p, i) => i % 2), w: 0.45, col: [0.66, 0.78, 0.56], seed: 13 }); yield;
    K.hang({ kind: 'moss', pts: trail.filter((p, i) => !(i % 2)), w: 0.45, col: [0.6, 0.68, 0.52], seed: 17 }); yield;
    yield;
    // mossy boulders at the rock's foot and stones in the grass
    for (let i = 0; i < K.n(16); i++) {
      const x = -12 + R() * 26, z = -4.8 + R() * 6.5, r = 0.18 + R() * 0.5;
      if (!K.clear(x, z, r + 0.2)) continue;
      K.add(K.boulder(r, 50 + i, { color: R() < 0.5 ? '#6f735c' : '#7c7a6a' }), { at: [x, hgt(x, z) + r * 0.2, z], rot: R() * 6.28, scale: [1, 0.7, 1], cast: true, merge: true });
    }
    for (let i = 0; i < K.n(10); i++) {
      const x = -14 + R() * 30, r = 0.5 + R() * 0.7, z = ZB + 0.9 + R() * 0.6;
      K.add(K.boulder(r, 80 + i, { color: R() < 0.5 ? '#5a5e4c' : '#646452' }), { at: [x, hgt(x, z) + r * 0.1, z], rot: R() * 6.28, scale: [1.2, 0.75, 0.9], cast: i < 4, merge: true });
    }
    yield;
    // pebbles on the open earth before the battle (too small to hide anyone)
    for (let i = 0; i < K.n(26); i++) { const x = -5 + R() * 11, z = 1.1 + R() * 5, r = 0.03 + R() * 0.05; K.add(K.boulder(r, 120 + i, { color: '#7a7666' }), { at: [x, r * 0.15, z], rot: R() * 6.28, scale: [1, 0.6, 1], merge: true }); }
    yield;
    // the leaf litter and the moss on the earth
    const out = (x, z) => (x > LANE.x0 - 0.2 && x < LANE.x1 + 0.2 && z > LANE.z0 && z < LANE.z1) ? 0.25 : 1;
    K.decals({ kind: 'litter', n: K.n(150), x0: -12, x1: 14, z0: ZB + 0.8, z1: 7, s: [0.5, 1.3], y: hgt, dens: out, col: [0.5, 0.46, 0.4], seed: 19 }); yield;
    K.decals({ kind: 'moss', n: K.n(46), x0: -12, x1: 14, z0: ZB + 0.6, z1: 6, s: [0.6, 1.6], y: hgt, dens: (x, z) => out(x, z) * (z < -2.5 ? 1 : 0.5), seed: 23 }); yield;
    yield;
    // the grass of the clearing, thicker toward the rock and the trees
    K.grass({ x0: -14, x1: 16, z0: -5.4, z1: 2, n: Math.round(52000 * K.q.grass), h: [0.12, 0.3], tint: [0.9, 1, 0.85], sun: [0.2, 1, -0.6], sunCol: [0.9, 1, 0.7],
      dens: (x, z) => { const o = Math.max(0, Math.min(1, Math.max((-1.8 - z) / 1.6, (LANE.x0 - 0.3 - x) / 1.2, (x - LANE.x1 - 0.3) / 1.2)));
        return 0.3 + o * (0.25 + 0.45 * Math.sin(x * 1.7 + Math.sin(z * 2.3) * 2) ** 2); }, y: hgt });
    yield;
    // daylight through rents in the roof: its glow up there and the shafts it lets fall
    for (const [x, z, w, tilt] of [[0.8, -3.2, 2.6, 0.18], [-5.4, -2.4, 1.8, 0.1], [8.6, -2.6, 1.6, 0.24]]) {
      const top = RY(x, z) - 0.2;
      K.shaft({ x, z, w, h: top, col: 0xe8f0c0, opacity: 0.075, tilt });
      K.glowAt(x - Math.tan(tilt) * top * 0.5, top, z, w * 1.6, 0xdfffc8, 0.8);
    }
    K.motes({ n: K.n(160), x0: -6, x1: 8, z0: -4.5, z1: 1, y0: 0.2, y1: 5, col: 0xd8f0b0, size: 0.03 });
    for (const [x, y, z] of [[-6.2, 2.2, -2.6], [7.8, 2.4, -2.8]]) K.light(x, y, z, 0x9ad070, 0.9, 7, 0);
  }
};

/* The Mire - black water and things that breathe it: a bank of sodden marsh grass running out into still black water, reeds along its
   edge, drowned trees standing bare in the water, hummocks, mist lying low, and will-o'-wisps over the water under a grey-green sky */
REGIONS.swamp = {
  name: 'The Mire',
  look: { fog: 0x2a3228, near: 5, far: 24 },
  build: function* (K) {
    const R = K.rng(37), WY = -0.07;
    const bank = K.mat('swamp', 'floor', { vc: true, tint: [0.42, 0.42, 0.34] }); yield;
    // the bank: flat where the battle is, sloping under the water behind, an island or two out in it
    const edge = (x) => -2.25 - 0.6 * Math.sin(x * 0.55 + 1.2) - 0.35 * Math.sin(x * 1.3);
    const isle = (x, z) => Math.max(0, 1 - Math.hypot((x + 7.5) / 2.6, (z + 6.2) / 1.2)) + Math.max(0, 1 - Math.hypot((x - 9) / 3.2, (z + 7.5) / 1.4));
    const hgt = (x, z) => { const d = z - edge(x); let y = d >= 0 ? 0 : Math.max(-0.5, d * 0.35); y = Math.max(y, -0.5 + isle(x, z) * 0.62); return y; };
    K.ground({ mat: bank, x0: -26, x1: 28, z0: -16, z1: 24, step: 0.4, height: hgt, ao: (x, z) => ramp((hgt(x, z) + 0.2) / 0.2, 0.3) });
    yield;
    K.water({ y: WY, x0: -60, x1: 60, z0: -60, z1: 30, col: [0.06, 0.075, 0.06] });
    K.sky({ top: 0x1c2420, horizon: 0x56624e });
    yield;
    // drowned trees, bare and black with wet, a few with a last rag of leaves
    const dead = [];
    for (let i = 0; i < K.n(12); i++) {
      const x = -15 + i * 2.7 + R() * 1.4, z = -3.6 - R() * 6;
      if (!K.clear(x, z, 0.7)) continue;
      dead.push({ kind: 'oak', x, y: hgt(x, z), z, scale: 0.9 + R() * 0.6, seed: 400 + i, leaves: R() < 0.12 });
    }
    const dg = K.trees(dead, { bark: [0.42, 0.4, 0.36], tint: [0.7, 0.66, 0.4], leafK: 0.16 }), dtops = K.boughs(dg, { n: K.n(40), y0: 1.6, seed: 43 }); yield;
    K.add(dg, { cast: true });
    yield;
    // the drowned giants further out, standing in the mist in rows, each fainter: their crowns fill the sky of a tall screen
    const giants = [];
    for (let i = 0; i < K.n(14); i++) { const x = -16 + i * 2.5 + R() * 1.5, z = -7.5 - R() * 7; giants.push({ kind: 'oak', x, y: hgt(x, z), z, scale: 2.2 + R() * 1.2, seed: 440 + i, leaves: R() < 0.2 }); }
    giants.push({ kind: 'oak', x: -3.6, y: 0, z: -2.9, scale: 2.7, seed: 470, leaves: false }, { kind: 'oak', x: 6.2, y: hgt(6.2, -4.4), z: -4.4, scale: 3.0, seed: 471, leaves: false });
    const gtops = [];
    for (const half of [giants.slice(0, 8), giants.slice(8)]) { const gg = K.trees(half, { bark: [0.36, 0.36, 0.33], tint: [0.55, 0.56, 0.36], leafK: 0.2 }); gtops.push(...K.boughs(gg, { n: K.n(55), y0: 2.4, seed: 47 + half.length })); K.add(gg, { cast: true }); yield; }
    yield;
    // grey moss hanging in beards from the boughs (never low over the battle)
    const beards = [];
    for (const [x, y, z] of dtops.concat(gtops)) { let len = 0.5 + R() * 1.9; if (!K.clear(x, z, 0.3)) len = Math.min(len, y - 2.6); if (len > 0.3) beards.push([x, y, z, len]); }
    K.hang({ kind: 'moss', pts: beards, w: 0.6, col: [0.44, 0.48, 0.4], seed: 29 }); yield;
    yield;
    // the far tree lines, layered in the mist
    K.skyline({ kind: 'trees', col: 0x2e3c30, seed: 5, r: 34, h: 12, layer: 0 });
    K.skyline({ kind: 'trees', col: 0x46564a, seed: 9, r: 48, h: 9, layer: 1 });
    yield;
    // hummocks of marsh grass along the edge and out in the water
    const hum = K.S.lumpy(2, 0.2, 5, true), humM = K.mat('swamp', 'bush', { tint: [0.6, 0.62, 0.5] });
    for (let i = 0; i < K.n(14); i++) {
      const x = -13 + R() * 27, z = edge(x) - 0.3 - R() * 3.5, r = 0.3 + R() * 0.4;
      if (!K.clear(x, z, r)) continue;
      const m = new K.T.Mesh(hum, humM); K.add(m, { at: [x, WY - r * 0.35, z], scale: [r * 1.4, r * 0.55, r], rot: R() * 6.28, cast: true, merge: true });
    }
    yield;
    // a few drowned stones
    for (let i = 0; i < K.n(7); i++) { const x = -12 + R() * 24, z = -3 - R() * 6; if (!K.clear(x, z, 0.6)) continue; K.add(K.boulder(0.3 + R() * 0.4, 90 + i, { color: '#4e5448' }), { at: [x, WY, z], rot: R() * 6.28, scale: [1, 0.6, 1], cast: true, merge: true }); }
    yield;
    // reeds thick along the water's edge and in the shallows, marsh grass on the bank
    // (reeds in clumps along the edge and on the islands, the water open between them; sodden grass on the bank)
    const clump = (x, z) => Math.max(0, Math.sin(x * 2.1 + 0.7) * Math.sin(z * 1.7 + x * 0.4) * 1.6 - 0.5);
    K.grass({ x0: -16, x1: 18, z0: -10, z1: -0.9, n: Math.round(9000 * K.q.grass), h: [0.5, 1.05], w: [0.012, 0.022], lean: 0.25, y: hgt, tint: [1.15, 0.95, 0.62], sun: [-0.3, 0.5, -1], sunCol: [0.8, 0.9, 0.6],
      dens: (x, z) => { const d = z - edge(x); return (d > -1.2 && d < 0.4 ? 1 : isle(x, z) > 0.15 ? 0.9 : 0) * clump(x, z); } });
    K.grass({ x0: -16, x1: 18, z0: -3.4, z1: 2, n: Math.round(26000 * K.q.grass), h: [0.08, 0.2], y: hgt,
      dens: (x, z) => z - edge(x) > 0.05 ? (z < -1.6 || x < LANE.x0 || x > LANE.x1 ? 1 : 0.4) : 0 });
    yield;
    K.mist({ y: 0.12, x0: -20, x1: 22, z0: -14, z1: -1.6, col: '200,214,196', opacity: 0.55, layers: 2 });
    K.mist({ y: 0.4, x0: -24, x1: 26, z0: -22, z1: -4, col: '190,204,186', opacity: 0.35, layers: 1 });
    K.wisp(-4.2, 0.55, -4.4, 0x9cffb8); K.wisp(5.6, 0.7, -5.6, 0xb8ffd0); K.wisp(-9.5, 0.5, -7.5, 0x9cffb8);
  }
};

/* The Necropolis - the dead keep better order than the living: a graveyard under a cold moon, rows of mausoleums behind an iron
   railing, headstones over their graves, skulls and guttering candles at the tombs' feet, bare trees, and a mist lying in the rows */
REGIONS.undead = {
  name: 'The Necropolis',
  look: { fog: 0x1a1d2a, near: 4, far: 22 },
  build: function* (K) {
    const R = K.rng(53);
    const dirt = K.mat('graveyard', 'floor2', { vc: true, tint: [0.62, 0.6, 0.62] }); yield;
    K.ground({ mat: dirt, x0: -30, x1: 32, z0: -40, z1: 24, step: 0.5, ao: () => 1 });
    K.sky({ top: 0x080a16, horizon: 0x1a1d2a, moon: [0.42, 0.13, -1], moonCol: 0xdde6ff });
    yield;
    // the plot: a row of mausoleums at the back, the graves before them and out to both sides (tile x, y -> world x - 16, z - 9)
    const tombs = [], graves = [], OX = -16, OZ = -9.4;
    for (let x = 2; x < 32; x += 2 + (R() < 0.3 ? 1 : 0)) tombs.push([x, 3 + (R() < 0.3 ? 1 : 0)]);
    for (let y = 5; y < 9; y++) for (let x = 1; x < 33; x++) {
      const wx = x + 0.5 + OX, wz = y + 0.5 + OZ;
      if ((x + y) % 2 && R() < 0.75 * K.q.density + 0.15 && K.clear(wx, wz, 0.4)) graves.push([x, y]);
    }
    const g = K.graves({ cols: 34, rows: 11, tombs, graves, face: 0 }); g.position.set(OX, 0, OZ); K.add(g, { cast: true }); g.userData.idleJoin = true;
    yield;
    // the railing round the plot behind the tombs
    const fence = K.mat('graveyard', 'fence'); yield;
    K.wall({ mat: fence, x0: -24, x1: 26, z: OZ + 1.6, h: 1, noAo: true });
    yield;
    // bare trees among the tombs
    const trees = [];
    for (let i = 0; i < K.n(8); i++) { const x = -14 + i * 4 + R() * 2, z = -7.4 - R() * 2; trees.push({ kind: 'oak', x, z, scale: 1.1 + R() * 0.5, seed: 500 + i, leaves: false }); }
    K.add(K.trees(trees, { bark: [0.5, 0.5, 0.54] }), { cast: true }); yield;
    yield;
    // great dead trees further back, their crowns black against the sky, and the dead wood beyond them in the mist
    const old = [];
    for (let i = 0; i < K.n(9); i++) { const x = -15 + i * 3.6 + R() * 1.6, z = -11 - R() * 5; old.push({ kind: 'oak', x, z, scale: 2.4 + R() * 1.0, seed: 540 + i, leaves: false }); }
    K.add(K.trees(old, { bark: [0.3, 0.3, 0.34] }), { cast: false }); yield;
    K.skyline({ kind: 'bare', col: 0x161a26, seed: 21, r: 36, h: 13, layer: 0 });
    yield;
    // skulls and bones by the graves, candles left at the tombs
    const B = K.bones(); yield;
    for (let i = 0; i < K.n(10); i++) { const x = -10 + R() * 22, z = -3.2 - R() * 1.2; if (K.clear(x, z, 0.3)) B.heap(x, z, R() * 0.6 - 0.3, 70 + i); }
    for (const [tx, ty] of tombs) if (R() < 0.4) B.candles(tx + 0.5 + OX + 0.3, ty + 0.5 + OZ + 0.62, 0, tx * 13 + ty);
    K.add(B.build(), { cast: false });
    yield;
    // the cold lights: a lantern of ghost-light on either side, mist in the rows
    K.prop('brazier', -5.5, -3.4, { seed: 5, cold: true }); K.prop('brazier', 6.5, -3.8, { seed: 6, cold: true }); yield;
    K.grass({ x0: -14, x1: 16, z0: -7.5, z1: 2, n: Math.round(30000 * K.q.grass), h: [0.07, 0.2], tint: [0.75, 0.8, 0.72], sun: [0.42, 0.13, -1], sunCol: [0.6, 0.7, 1],
      dens: (x, z) => (z < -1.9 || x < LANE.x0 || x > LANE.x1 ? 0.35 + 0.65 * Math.sin(x * 1.3 + z * 0.7) ** 2 : 0.25) });
    K.mist({ y: 0.15, x0: -22, x1: 24, z0: -14, z1: -1.4, col: '170,180,220', opacity: 0.5, layers: 2 });
  }
};

/* The Sunken Sands - tombs the dunes swallowed whole: a pillared tomb hall of the pyramid's own glyph-cut sandstone. The sand has come
   in: dunes pour in at one side, drift against the columns and the back wall, dust the floor's inlay. A rent in the high ceiling lets a
   shaft of hot light and a thin fall of sand down into the hall. Sarcophagi and urns in the aisle, a golden idol on its altar, the bones
   of the robbers who never left, braziers burning */
REGIONS.desert = {
  name: 'The Sunken Sands',
  look: { fog: 0x24190f, near: 4, far: 20 },
  build: function* (K) {
    const T = K.T, R = K.rng(61), N = vnoise(67), ZW = -5.4, ZC = -3.3, HC = 5.4, HR = 9;
    const glyph = K.mat('pyramid', 'wall', { vc: true, tint: [0.46, 0.39, 0.3] }); yield;
    const glyph2 = K.mat('pyramid', 'wall2', { vc: true, tint: [0.46, 0.39, 0.3] }); yield;
    const inlay = K.mat('pyramid', 'floor2', { vc: true, tint: [0.4, 0.34, 0.27] }); yield;
    const sand = K.mat('pyramid', 'floor', { vc: true, tint: [0.52, 0.43, 0.32] }); yield;
    const stone = K.mat('dgDesert', 'wall', { vc: true, tint: [0.5, 0.42, 0.33] }); yield;
    const ceil = K.mat('pyramid', 'ceil', { vc: true, tint: [0.5, 0.43, 0.35] }); yield;
    // the sand: drifts against the back wall and round the columns, a dune pouring in at the left, never on the battle's ground
    const laneK = (x, z) => { const dx = Math.max(LANE.x0 - 0.6 - x, x - LANE.x1 - 0.6, 0), dz = Math.max(LANE.z0 - 0.5 - z, 0); return z > LANE.z1 + 0.4 && x > -9 && x < 10 ? 0 : Math.min(1, Math.hypot(dx, dz) / 1.4); };
    const dune = (x, z) => {
      const back = Math.max(0, 1 - (z - ZW) / 2.4) * (0.9 + 0.8 * fbm(N, x * 0.25, 3)), left = 3.2 * Math.exp(-(((x + 8.5) / 3.6) ** 2) - (((z + 4.2) / 2.6) ** 2)), right = 1.5 * Math.exp(-(((x - 9.5) / 3) ** 2) - (((z + 2.6) / 2.2) ** 2));
      const ripple = 0.06 * Math.sin(x * 2.3 + z * 1.1 + 2 * fbm(N, x * 0.5, z * 0.5));
      return (back * 0.55 + left * 0.6 + right * 0.6 + ripple) * laneK(x, z);
    };
    K.ground({ mat: inlay, x0: -26, x1: 28, z0: ZW, z1: 24, step: 0.5, uv: { s: 0.5, r: 0 }, vary: 0.25, seed: 69, ao: (x, z) => ramp((z - ZW) / 1.2, 0.45) });
    K.ground({ mat: sand, x0: -26, x1: 28, z0: ZW - 0.3, z1: 10, step: 0.3, height: (x, z) => dune(x, z) - 0.035, uv: { s: 0.4, r: 0.3 }, vary: 0.18, seed: 71, ao: (x, z) => 0.8 + 0.25 * Math.min(1, dune(x, z)) });
    yield;
    // the back wall of glyphs, rising to the aisle's ceiling
    for (let x = -26; x < 28; x += 2) K.wall({ mat: R() < 0.35 ? glyph2 : glyph, x0: x, x1: x + 2, z: ZW, h: HC + 0.6, ao: (u, y) => ramp(y / 0.4, 0.55) * (0.75 + 0.25 * Math.max(0, 1 - y / 6)) });
    yield;
    // the colonnade: fluted columns of sandstone under an architrave, one broken, its drum lying in the sand
    const COL = [-13.4, -9.6, -5.8, -2.0, 1.8, 5.6, 9.4, 13.2], broken = 5.6;
    for (const x of COL) { if (!K.seen(x)) continue; K.column(stone, x, ZC, x === broken ? 2.3 : HC, { r: 2.5, seed: (x * 7) | 0, cap: x === broken ? 0 : undefined }); }
    yield;
    { const g = K.S.column(1.2, 3).clone(); g.scale(2.5, 1, 2.5); g.rotateZ(Math.PI / 2); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 2.2, U.getY(i) * 1.2);
      K.add(new T.Mesh(g, stone), { at: [6.9, 0.3, ZC + 0.9], rot: 0.5, cast: true, merge: true }); }
    for (let i = 0; i + 1 < COL.length; i++) if (COL[i] !== broken && COL[i + 1] !== broken) K.block(stone, COL[i] - 0.45, HC, ZC - 0.45, COL[i + 1] + 0.45, HC + 0.6, ZC + 0.45, () => 0.55);
    K.block(stone, -26, HC, ZC - 0.45, COL[0] + 0.45, HC + 0.6, ZC + 0.45, () => 0.55); K.block(stone, COL[COL.length - 1] - 0.45, HC, ZC - 0.45, 28, HC + 0.6, ZC + 0.45, () => 0.55);
    yield;
    // (over the broken column the architrave has fallen: a stub each side)
    K.block(stone, COL[4] - 0.45, HC, ZC - 0.45, COL[4] + 1.4, HC + 0.6, ZC + 0.45, () => 0.5); K.block(stone, COL[6] - 1.2, HC, ZC - 0.45, COL[6] + 0.45, HC + 0.6, ZC + 0.45, () => 0.5);
    yield;
    // the aisle's ceiling behind the colonnade, and the clerestory wall over it up to the hall's ceiling
    K.roof({ mat: ceil, x0: -26, x1: 28, z0: ZW, z1: ZC, step: 1, y: () => HC + 0.6, ao: () => 0.35 });
    K.wall({ mat: glyph2, x0: -26, x1: 28, z: ZC + 0.46, y0: HC + 0.6, h: HR - HC - 0.6, ao: (u, y) => 0.32 + 0.2 * (y / 3) });
    yield;
    // the hall's ceiling, high over the battle, with its rent: the sky's glare beyond and light falling through
    const HX0 = -1.6, HX1 = 2.6, HZ0 = -2.8, HZ1 = 1.4, cy = () => HR;
    K.roof({ mat: ceil, x0: -26, x1: HX0, z0: ZC, z1: 18, step: 1.5, y: cy, ao: () => 0.3 });
    K.roof({ mat: ceil, x0: HX1, x1: 28, z0: ZC, z1: 18, step: 1.5, y: cy, ao: () => 0.3 });
    K.roof({ mat: ceil, x0: HX0, x1: HX1, z0: ZC, z1: HZ0, step: 0.5, y: cy, ao: () => 0.3 });
    K.roof({ mat: ceil, x0: HX0, x1: HX1, z0: HZ1, z1: 18, step: 1.5, y: cy, ao: () => 0.3 });
    for (const [x0, z0, x1, z1] of [[HX0 - 0.3, HZ0 - 0.3, HX1 + 0.3, HZ0], [HX0 - 0.3, HZ1, HX1 + 0.3, HZ1 + 0.3], [HX0 - 0.3, HZ0, HX0, HZ1], [HX1, HZ0, HX1 + 0.3, HZ1]]) K.block(stone, x0, HR, z0, x1, HR + 0.5, z1, () => 0.45);
    const sky = new T.Mesh(new T.PlaneGeometry(HX1 - HX0 + 1, HZ1 - HZ0 + 1), new T.MeshBasicMaterial({ color: 0xfff0c8, fog: false })); sky.rotation.x = Math.PI / 2; sky.position.set((HX0 + HX1) / 2, HR + 0.6, (HZ0 + HZ1) / 2); K.add(sky, { receive: false });
    K.shaft({ x: 0.5, z: -0.7, w: 3.6, h: HR, col: 0xffd890, opacity: 0.07, tilt: 0.12 });
    K.fall({ x: 2.2, z: -2.4, w: 0.35, y0: HR, y1: 0, col: 0xe8c890, opacity: 0.4 });
    K.glowAt(0.4, HR - 0.2, -0.7, 4.5, 0xffe0a0, 0.55);
    K.light(0.6, 6.5, -0.8, 0xffd8a0, 1.2, 14, 0);
    yield;
    // the aisle: sarcophagi, urns, the idol on its altar, a strongbox, the robbers' bones half in the sand
    const sarc = (x, z, rot) => {
      const g = new T.Group(); const b = (m, w, h, d, y) => { const me = new T.Mesh(K.S.rbox(w, h, d, 0.03).clone(), m); me.position.y = y; g.add(me); };
      b(glyph2, 1.05, 0.42, 0.5, 0.21); b(stone, 1.12, 0.07, 0.56, 0.455); b(stone, 0.98, 0.07, 0.44, 0.52); b(stone, 0.7, 0.05, 0.3, 0.575);
      K.add(g, { at: [x, dune(x, z) * 0.4, z], rot, cast: true }); g.userData.idleJoin = true;
    };
    sarc(-3.9, ZW + 0.75, 0.04); sarc(3.7, ZW + 0.8, -0.03); sarc(11.4, ZW + 0.7, 0.1);
    for (const [x, z, s] of [[-6.8, -4.7, 0.36], [-6.3, -4.4, 0.3], [-0.6, -4.8, 0.34], [6.8, -4.6, 0.36], [7.3, -4.9, 0.3], [12.6, -4.2, 0.34], [-11.6, -4.6, 0.36]]) K.furn('vase', x, z, { y: dune(x, z) * 0.6, scale: s, rot: R() * 6 }); yield;
    yield;
    K.prop('shrine', 1.0, ZW + 0.55, { seed: 5, scale: 1.5 }); K.furn('tidol', 1.0, ZW + 0.55, { y: 0.78, scale: 0.42 }); yield;
    K.prop('lchest', -1.3, ZW + 0.7, { rot: 0.2, seed: 7 }); K.furn('chest', 8.4, -4.4, { rot: -0.4, scale: 0.42 }); yield;
    const B = K.bones(); yield;
    for (let i = 0; i < K.n(9); i++) { const x = -10 + R() * 21, z = -4.4 + R() * 2.2; if (K.clear(x, z, 0.4)) B.heap(x, z, R() * 6, 90 + i); }
    K.add(B.build(), { cast: false });
    yield;
    // braziers before the columns, and the dust that hangs in the light
    K.prop('brazier', -4.0, -2.45, { seed: 3 }); K.prop('brazier', 7.6, -2.5, { seed: 4 }); yield;
    K.decals({ kind: 'sand', n: K.n(60), x0: -9, x1: 11, z0: -3, z1: 6, s: [0.8, 2.2], dens: () => 0.6, col: [0.9, 0.8, 0.64], seed: 73 }); yield;
    K.motes({ n: K.n(200), x0: -3, x1: 4, z0: -3, z1: 1.5, y0: 0.3, y1: 7, col: 0xffe0a8, size: 0.03 });
  }
};

/* The Frostdeep - ice older than the mountain: a cavern in the glacier's root. Its walls are falls of blue ice, glassy and lit from
   within; its roof, far up in the dark, hangs with icicles longer than a man; shelves of ice jut over the floor with fringes of
   icicles; spires of crystal ice and frost-bound boulders stand in the snow; pools frozen hard; a cold mist on the floor, snow sifting
   down through a crack where pale light falls */
REGIONS.tundra = {
  name: 'The Frostdeep',
  look: { fog: 0x0b1724, near: 4, far: 19 },
  build: function* (K) {
    const T = K.T, R = K.rng(71), N = vnoise(73), ZB = -5.2;
    const RY = (x, z) => 9.6 + 2 * fbm(N, x * 0.2 + 30, z * 0.2) + Math.max(0, z) * 0.1;
    const snow = K.mat('tundra', 'floor', { vc: true, tint: [0.22, 0.26, 0.33] }); yield;
    const rock = K.rockMat({ color: '#56606e' }); yield;
    const ice = K.ice({ seed: 31, vc: true, col: 0x36536e, glow: 0x041222, spec: 0x2a3a48, shine: 30 }), iceC = K.ice({ seed: 37, clear: 0.22, col: 0x2e4862, glow: 0x0a2440 }); yield;
    const sn = (x, z) => { const o = Math.max(0, Math.min(1, Math.max((LANE.z0 - 0.4 - z) / 1.5, (LANE.x0 - 0.4 - x) / 1.5, (x - LANE.x1 - 0.4) / 1.5))); return o * (0.06 + 0.3 * fbm(N, x * 0.5, z * 0.5)) + (z < ZB + 1.4 ? (ZB + 1.4 - z) * 0.35 : 0); };
    K.ground({ mat: snow, x0: -26, x1: 28, z0: -12, z1: 24, step: 0.45, height: sn, uv: { s: 0.6, r: 0.3 }, vary: 0.38, seed: 75, ao: (x, z) => ramp((z - ZB) / 2, 0.55) });
    yield;
    // the cavern's wall behind: frost-bound rock, bulging, climbing into the dark; falls of ice frozen down it
    const frost = K.rockMat({ color: '#5d6c80' }); yield;
    K.rockFace({ mat: frost, x0: -26, x1: 28, y0: -0.5, y1: 13, z: ZB, step: 0.35, uv: 0.45,
      dz: (x, y) => (fbm(N, x * 0.9, y * 0.12) - 0.5) * 1.6 + (fbm(N, x * 0.3 + 9, y * 0.3) - 0.5) * 1.4 - y * 0.06,
      ao: (x, y, d) => ramp((y + 0.4) / 1.2, 0.5) * Math.max(0.08, 1 - y / 10) ** 1.3 * Math.min(1.3, 0.6 + d * 0.55) });
    yield;
    K.roof({ mat: rock, x0: -26, x1: 28, z0: ZB - 1.5, z1: 18, step: 0.9, uv: 0.45, y: RY, ao: (x, z) => 0.22 + 0.1 * fbm(N, x * 0.4, z * 0.4) });
    yield;
    // icicles from the roof
    const ic = [];
    for (let i = 0; i < K.n(110); i++) { const x = -10 + R() * 22, z = ZB + 0.3 + R() * 12, l = 0.4 + R() * R() * 3; ic.push([x, RY(x, z) + 0.15, z, l, 0.06 + l * 0.05]); }
    K.icicles(ic, iceC);
    yield;
    // the ice falls: great icicles grown down the wall from ledges high up, the longest reaching the floor
    const falls = [];
    for (let x = -14; x < 16; x += 0.5 + R() * 0.9) {
      if (!K.seen(x)) continue; const top = 10.4 + R() * 2, z = ZB + 0.35 + (fbm(N, x * 0.33, top * 0.33) - 0.5) * 1.8 - top * 0.09 + 0.3 + R() * 0.3;
      const len = R() < 0.4 ? top + 0.3 : 4 + R() * (top - 5); falls.push([x, top, z, len, 0.14 + R() * 0.34]);
    }
    K.icicles(falls, ice);
    yield;
    const lumpy = K.S.lumpy(2, 0.25, 7, true);
    yield;
    // spires of ice and clusters of crystal before the falls
    const cg = K.S.crystal(); yield;
    const spire = (x, z, s, n) => { for (let k = 0; k < n; k++) { const me = new T.Mesh(cg, iceC); me.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7); K.add(me, { at: [x + (R() - 0.5) * s * 0.12, sn(x, z) - 0.05, z + (R() - 0.5) * s * 0.1], scale: [s * (0.6 + R() * 0.5), s * (0.8 + R() * 0.9), s * (0.6 + R() * 0.5)], cast: true, merge: true }); } };
    for (const [x, z, s, n] of [[-5.6, -3.9, 9, 5], [-8.8, -3.0, 6, 4], [6.6, -4.0, 11, 6], [9.8, -2.6, 6, 3], [-12, -3.4, 8, 4], [13, -3.6, 9, 5], [2.7, -4.4, 5, 3], [-2.6, -4.3, 4, 3]]) if (K.seen(x) && K.clear(x, z, 0.5)) spire(x, z, s, K.n(n));
    yield;
    // boulders bound in frost, snow on their shoulders
    for (let i = 0; i < K.n(14); i++) {
      const x = -13 + R() * 27, z = -4.6 + R() * 6, r = 0.25 + R() * 0.55; if (!K.clear(x, z, r + 0.2)) continue;
      K.add(K.boulder(r, 130 + i, { color: '#8a96a6' }), { at: [x, sn(x, z) + r * 0.1, z], rot: R() * 6, scale: [1, 0.7, 1], cast: true, merge: true });
      K.add(new T.Mesh(lumpy, snow), { at: [x, sn(x, z) + r * 0.52, z], scale: [r * 0.85, r * 0.22, r * 0.8], rot: R() * 6, merge: true });
    }
    yield;
    // pools frozen hard, glassy
    for (const [x, z, rx, rz] of [[-6.8, -2.4, 1.6, 0.7], [8.4, -1.6, 1.2, 0.6], [-5.6, 2.4, 1.4, 0.5], [7.4, 3.4, 1.8, 0.6]]) {
      const g = new T.CircleGeometry(1, 32); g.rotateX(-Math.PI / 2);
      K.add(new T.Mesh(g, iceC), { at: [x, sn(x, z) + 0.012, z], scale: [rx, 1, rz], rot: R() });
    }
    yield;
    // the frozen dead, and snow blown over the floor
    const B = K.bones(); yield;
    for (let i = 0; i < K.n(6); i++) { const x = -9 + R() * 19, z = -4.2 + R() * 2; if (K.clear(x, z, 0.4)) B.heap(x, z, R() * 6, 150 + i); }
    K.add(B.build(), { cast: false });
    K.decals({ kind: 'snow', n: K.n(70), x0: -10, x1: 12, z0: -4.6, z1: 7, s: [0.8, 2.2], y: sn, dens: () => 0.8, seed: 77 }); yield;
    yield;
    // the light: cold glows in the ice, pale light down a crack, snow sifting through it, mist on the floor
    K.light(-5.4, 1.4, -3.4, 0x5ab0ff, 1.6, 7, 0.05); K.light(6.8, 1.6, -3.6, 0x5ab0ff, 1.6, 7, 0.05); K.light(0.8, 6, -1.2, 0xcfe6ff, 1.1, 13, 0);
    K.glowAt(-5.6, 1.2, -3.8, 2.6, 0x4aa8ff, 0.35, true); K.glowAt(6.6, 1.4, -4.0, 3, 0x4aa8ff, 0.35, true);
    K.shaft({ x: 0.8, z: -1.6, w: 2.4, h: RY(0.8, -1.6), col: 0xd8ecff, opacity: 0.08, tilt: 0.1 });
    K.glowAt(0.4, RY(0.8, -1.6) - 0.3, -1.6, 3, 0xe0f0ff, 0.6);
    K.motes({ n: K.n(260), x0: -6, x1: 8, z0: -4.5, z1: 2, y0: 0.1, y1: 7, col: 0xf0f6ff, size: 0.028 });
    K.mist({ y: 0.1, x0: -22, x1: 24, z0: -10, z1: -1.4, col: '190,210,235', opacity: 0.16, layers: 2 });
  }
};

/* The Drowned Halls - flooded vaults where the tide never leaves: a hall of the sunken temple's green stone, its floor under a hand of
   still sea water that throws the light about. An arcade of deep arches runs back from it into flooded passages, a cold sea-glow at
   their ends; sea wrack hangs from the cornice, weed grows thick along the walls, water runs down from the vault in threads. Barrels
   and crates of a wreck lie half sunk, green with growth; broken columns stand in the water */
REGIONS.sea = {
  name: 'The Drowned Halls',
  look: { fog: 0x071a1c, near: 3, far: 17 },
  build: function* (K) {
    const T = K.T, R = K.rng(81), ZW = -4.8, H = 13, WY = 0.05, YB = 4.2;
    const wall = K.mat('temple', 'wall', { vc: true, tint: [0.4, 0.48, 0.46] }); yield;
    const wall2 = K.mat('temple', 'wall2', { vc: true, tint: [0.4, 0.48, 0.46] }); yield;
    const floor = K.mat('temple', 'floor', { vc: true, tint: [0.44, 0.5, 0.48] }); yield;
    const trim = K.mat('temple', 'trim', { vc: true, tint: [0.46, 0.53, 0.5] }); yield;
    K.ground({ mat: floor, x0: -26, x1: 28, z0: ZW, z1: 24, step: 0.5, uv: { s: 0.5, r: 0 }, vary: 0.3, seed: 85, ao: (x, z) => ramp((z - ZW) / 1.2, 0.4) });
    yield;
    // the back wall: an arcade of deep arches, flooded passages running back into the dark
    const AO = (u, y) => ramp(y / 0.5, 0.45) * (0.45 + 0.55 * Math.max(0.03, 1 - y / 9) ** 1.5);
    const deep = (u) => Math.min(1, 0.05 + 0.75 * u ** 1.6 + 0.35 * Math.exp(-((u - 0.08) ** 2) / 0.006));
    const ARCH = [];
    for (let x = -26; x < 28; x += 4) {
      const cx = x + 2;
      if (cx > -13 && cx < 16) { K.archWall({ mat: R() < 0.3 ? wall2 : wall, x0: x, x1: x + 4, z: ZW, h: YB, cx, w: 1.9, ah: 3.2, depth: 5, steps: 12, inAo: deep, end: wall, ao: AO, side: trim }); ARCH.push(cx); yield; }
      else K.wall({ mat: wall, x0: x, x1: x + 4, z: ZW, h: YB, ao: AO });
    }
    K.wall({ mat: wall2, x0: -26, x1: 28, z: ZW, y0: YB, h: H - YB, ao: (u, y) => AO(u, y + YB) });
    for (let x = -26; x <= 28; x += 4) K.block(trim, x - 0.28, 0, ZW, x + 0.28, YB, ZW + 0.24, (xx, y) => AO(0, y));
    K.block(trim, -26, YB - 0.1, ZW, 28, YB + 0.18, ZW + 0.32, () => 0.42);
    yield;
    // the vault over the hall
    const VY = (x, z) => 7.2 + 2.6 * Math.sin(Math.min(1, Math.max(0, (z - ZW) / 12)) * Math.PI);
    K.roof({ mat: trim, x0: -26, x1: 28, z0: ZW, z1: 18, step: 0.6, uv: 0.5, y: VY, ao: () => 0.25 });
    yield;
    // the water over the floor, and the light it throws on the stone under it
    K.water({ y: WY, x0: -60, x1: 60, z0: ZW - 6, z1: 30, col: [0.03, 0.09, 0.09], opacity: 0.62, spec: [0.6, 0.75, 0.75] });
    K.caustics({ x0: -14, x1: 16, z0: ZW - 5, z1: 6, y: 0.008, col: 0x5ad0c8, opacity: 0.22, rep: 0.55 });
    yield;
    // the sea-glow down the passages
    for (const cx of [ARCH[1], ARCH[ARCH.length - 2]]) { if (cx === undefined) continue; K.light(cx, 1.1, ZW - 4.2, 0x3ad6c4, 1.7, 6, 0.08); K.glowAt(cx, 1.2, ZW - 4.7, 2.2, 0x3ad6c4, 0.45, true); }
    yield;
    // broken columns standing in the water
    for (const [x, z, h] of [[-9.6, -3.2, 4.0], [-5.8, -3.0, 1.6], [7.8, -3.1, 4.0], [11.6, -3.3, 2.2], [-13.4, -3.1, 3.1]]) if (K.seen(x)) K.column(trim, x, z, h, { r: 2, seed: (x * 9) | 0, cap: h > 3.5 ? undefined : 0, ao: (y) => ramp(y / 0.6, 0.5) * (0.6 + 0.4 * Math.max(0, 1 - y / 6)) });
    yield;
    // sea wrack from the cornice and the arches, and threads of water down from the vault
    const wr = [];
    for (let i = 0; i < K.n(44); i++) wr.push([-12 + R() * 27, YB + 0.05, ZW + 0.34 + R() * 0.06, 0.6 + R() * 1.6]);
    for (const cx of ARCH) for (let k = 0; k < 3; k++) wr.push([cx + (R() - 0.5) * 1.4, 3.1 + R() * 0.2, ZW + 0.05, 0.4 + R() * 0.9]);
    K.hang({ kind: 'weed', pts: wr, w: 0.45, col: [0.5, 0.62, 0.42], seed: 87 }); yield;
    for (const [x, z] of [[-6.6, -2.7], [9.2, -2.2], [-2.2, -4.1]]) if (K.seen(x)) { K.fall({ x, z, w: 0.22, y0: VY(x, z), y1: WY, col: 0xbfe8ee, opacity: 0.45 }); K.glowAt(x, WY + 0.05, z, 0.7, 0xbfe8ee, 0.25, true); }
    yield;
    // weed thick along the walls and round the columns, under and through the water
    K.grass({ x0: -14, x1: 16, z0: ZW + 0.1, z1: 2, n: Math.round(16000 * K.q.grass), h: [0.2, 0.6], w: [0.012, 0.024], lean: 0.3, tint: [0.24, 0.34, 0.24], sun: [0.1, 1, 0.2], sunCol: [0.4, 0.8, 0.7],
      dens: (x, z) => Math.max(0, 1 - (z - ZW) / 1.1) * (0.4 + 0.6 * Math.sin(x * 1.9) ** 2) });
    yield;
    // the wreck's stores, half sunk and grown over
    const tint = (g) => g.traverse(m => { if (m.isMesh && m.material && m.material.color && !m.material.transparent) { m.material = m.material.clone(); m.material.color.multiply(new T.Color(0.5, 0.65, 0.55)); } });
    for (const [kd, x, z, r] of [['cask', -4.2, -3.9, 0.3], ['crate', -3.1, -4.1, 0.2], ['cask', 5.2, -3.8, 1.3], ['crate', 6.1, -4.2, -0.4], ['sacks', 13.2, -3.4, 0.6], ['cask', -11.8, -3.0, 2], ['crate', 12.2, -2.6, 0.9]]) {
      if (!K.clear(x, z, 0.5)) continue; const g = kd === 'cask' ? K.furn('cask', x, z, { rot: r, scale: 0.42, y: -0.04 }) : K.prop(kd, x, z, { rot: r, seed: (x * 13) | 0, y: -0.06 }); if (g) tint(g);
      K.prop('moss', x + 0.3, z + 0.2, { seed: (x * 7) | 0 }); yield;
    }
    K.prop('chains', -0.6, ZW + 0.02, { seed: 3 }); K.prop('chains', 3.4, ZW + 0.02, { seed: 4 }); yield;
    const B = K.bones(); for (let i = 0; i < K.n(5); i++) { const x = -9 + R() * 19, z = -4.2 + R() * 1.6; if (K.clear(x, z, 0.4)) B.heap(x, z, R() * 6, 170 + i); }
    K.add(B.build(), { cast: false });
    K.motes({ n: K.n(140), x0: -6, x1: 8, z0: -4.5, z1: 1.5, y0: 0.2, y1: 4, col: 0x9af0d8, size: 0.022 });
  }
};

/* The Fallen Keep - a garrison that forgot the war ended: the inner ward of a broken castle under a cold moon. The curtain wall
   behind, its battlements gapped where the stones have fallen; a gatehouse with its portcullis half up and the moonlit land beyond;
   the great keep and a round tower rising behind, their crowns broken; the king's banners still hanging; suits of armour still
   standing guard, weapons racked, braziers burning, torches on the wall. Grass in the yard's flagstones, rubble under the gaps */
REGIONS.human = {
  name: 'The Fallen Keep',
  look: { fog: 0x1b1d2a, near: 5, far: 26 },
  build: function* (K) {
    const T = K.T, R = K.rng(91), N = vnoise(93), ZW = -4.8, HW = 4.2, TH = 1.0;
    const wall = K.mat('castle', 'wall', { vc: true, tint: [0.55, 0.53, 0.56] }); yield;
    const wall2 = K.mat('castle', 'wall2', { vc: true, tint: [0.55, 0.53, 0.56] }); yield;
    const yard = K.mat('street', 'floor', { vc: true, tint: [0.5, 0.5, 0.54] }); yield;
    const field = K.mat('siege', 'floor', { vc: true, tint: [0.4, 0.44, 0.4] }); yield;
    const M = K.S.hallMats(); yield;
    K.sky({ top: 0x070914, horizon: 0x343048, moon: [-0.45, 0.32, -1], moonCol: 0xeae4ff });
    K.skyline({ kind: 'hills', col: 0x181c28, seed: 13, r: 46, h: 5, layer: 0 });
    yield;
    // the ward's flagstones, the field beyond the walls
    K.ground({ mat: yard, x0: -26, x1: 28, z0: ZW, z1: 24, step: 0.5, uv: { s: 0.55, r: 0.05 }, vary: 0.3, seed: 95, ao: (x, z) => ramp((z - ZW) / 1.4, 0.5) });
    K.ground({ mat: field, x0: -40, x1: 40, z0: -50, z1: ZW - TH, step: 2, uv: { s: 0.3, r: 0.4 }, vary: 0.3, seed: 97, ao: () => 0.7 });
    yield;
    // the curtain wall: its face, its top, its battlements (gapped), the gate's arch with the land showing through
    const AO = (u, y) => ramp(y / 0.5, 0.5) * (0.6 + 0.4 * Math.min(1, y / HW));
    const GX = 1.0;
    for (let x = -26; x < 28; x += 2) {
      if (x === 0) K.archWall({ mat: wall, x0: x, x1: x + 2, z: ZW, h: HW, cx: GX, w: 1.5, ah: 2.6, depth: TH, open: true, inAo: (u) => 0.35 + 0.4 * u, ao: AO, side: wall2 });
      else K.wall({ mat: R() < 0.3 ? wall2 : wall, x0: x, x1: x + 2, z: ZW, h: HW, ao: AO });
    }
    K.block(wall, -26, HW - 0.01, ZW - TH, 28, HW + 0.12, ZW + 0.08, () => 0.7);
    yield;
    const rub = [];
    for (let x = -24.75; x < 27; x += 1.0) {
      const gap = fbm(N, x * 0.35, 7) > 0.62 && Math.abs(x - GX) > 2.5;
      if (gap) { if (R() < 0.6) rub.push(x); continue; }
      const h = 0.55 * (fbm(N, x * 0.9, 3) > 0.7 ? 0.55 : 1);
      K.block(wall, x - 0.27, HW + 0.12, ZW - 0.32, x + 0.27, HW + 0.12 + h, ZW + 0.06, () => 0.7);
    }
    yield;
    // the gatehouse: two towers over the gate, the portcullis half raised
    for (const tx of [GX - 1.9, GX + 1.9]) { K.block(wall, tx - 0.8, 0, ZW - 1.4, tx + 0.8, 7.2, ZW + 0.35, (x, y) => ramp(y / 0.6, 0.5) * (0.55 + 0.3 * Math.min(1, y / 7)));
      for (const dx of [-0.55, 0, 0.55]) K.block(wall, tx + dx - 0.2, 7.2, ZW + 0.06, tx + dx + 0.2, 7.75, ZW + 0.36, () => 0.65); }
    K.block(wall, GX - 1.1, HW, ZW - 1.2, GX + 1.1, 6.4, ZW + 0.3, (x, y) => 0.5 + 0.2 * (y - HW) / 2);
    const iron = K.metal({ col: 0x3a3a40, spec: 0x242428, shine: 18, seed: 3 });
    for (let i = -3; i <= 3; i++) K.add(new T.Mesh(K.S.rbox(0.04, 1.6, 0.04, 0.01).clone(), iron), { at: [GX + i * 0.2, 2.8, ZW - 0.5], merge: true, cast: true });
    for (let j = 0; j < 4; j++) K.add(new T.Mesh(K.S.rbox(1.42, 0.035, 0.05, 0.01).clone(), iron), { at: [GX, 2.15 + j * 0.42, ZW - 0.5], merge: true, cast: true });
    for (let i = -3; i <= 3; i++) K.add(new T.Mesh(new T.ConeGeometry(0.03, 0.14, 8).rotateX(Math.PI), iron), { at: [GX + i * 0.2, 1.95, ZW - 0.5], merge: true });
    yield;
    // the keep behind, square and huge, its crown broken; a round tower beyond the gate
    const KX = -7.2, KZ = ZW - 4.2, KW = 2.6, slit = new T.MeshBasicMaterial({ color: 0x050505 }), lit = new T.MeshBasicMaterial({ color: 0x5a3a14 });
    K.block(wall, KX - KW, 0, KZ - KW, KX + KW, 11.5, KZ + KW, (x, y) => 0.42 + 0.25 * Math.min(1, y / 10));
    for (let k = 0; k < 9; k++) { const x = KX - KW + 0.3 + k * (2 * KW - 0.6) / 8; if (k === 5 || k === 6) continue; K.block(wall, x - 0.22, 11.5, KZ + KW - 0.4, x + 0.22, 12.2 - (k === 4 ? 0.3 : 0), KZ + KW + 0.08, () => 0.55); }
    for (const [x, y] of [[KX - 1.2, 6.5], [KX + 1.2, 6.5], [KX, 9.2], [KX - 1.2, 3.4], [KX + 1.2, 3.4]]) K.add(new T.Mesh(new T.PlaneGeometry(0.16, 0.7), y > 9 ? lit : slit), { at: [x, y, KZ + KW + 0.012], receive: false });
    K.glowAt(KX, 9.2, KZ + KW + 0.1, 0.9, 0xffb060, 0.6, true);
    { const RX = 9.4, RZ = ZW - 2.6, rr = 2.0, hh = 9; const g = new T.CylinderGeometry(rr, rr * 1.06, hh, 40, 12, true); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * rr * 6.28, U.getY(i) * hh);
      g.translate(0, hh / 2, 0); aoAttr(T, g, (x, y) => 0.4 + 0.25 * Math.min(1, y / 8)); K.add(new T.Mesh(g, wall), { at: [RX, 0, RZ], cast: true, merge: true });
      for (let k = 0; k < 16; k++) { if (k > 9 && k < 13) continue; const a = k / 16 * Math.PI * 2, me = new T.Mesh(K.S.rbox(0.45, 0.55, 0.3, 0.03).clone(), wall); me.rotation.y = -a + Math.PI / 2; K.add(me, { at: [RX + Math.cos(a) * rr, hh + 0.27, RZ + Math.sin(a) * rr], merge: true, cast: true }); }
      K.add(new T.Mesh(new T.PlaneGeometry(0.16, 0.7), slit), { at: [RX, 5.8, RZ + rr + 0.02], receive: false }); }
    yield;
    // the king's banners, still hanging from the wall's top
    const bGeo = new T.PlaneGeometry(0.7, 1.5, 3, 10); { const P = bGeo.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), x = P.getX(i); P.setZ(i, Math.sin((0.75 - y) * 3 + x * 5) * 0.03 * (0.75 - y)); } bGeo.computeVertexNormals(); }
    for (const [x, s] of [[-4.6, 1], [-1.3, 0.85], [3.6, 1], [6.8, 0.75], [-10.4, 1], [12.6, 0.9]]) { if (!K.seen(x)) continue; const me = new T.Mesh(bGeo, M.banner); me.scale.set(1, s, 1); K.add(me, { at: [x, HW - 0.15 - 0.75 * s, ZW + 0.05] });
      K.add(new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.84, 8).rotateZ(Math.PI / 2), M.gold), { at: [x, HW - 0.12, ZW + 0.07], merge: true }); }
    for (const tx of [GX - 1.9, GX + 1.9]) { const me = new T.Mesh(bGeo, M.banner); me.scale.set(1.1, 1.4, 1); K.add(me, { at: [tx, 6.6 - 1.05, ZW + 0.37] }); }
    yield;
    // the garrison's things: armour standing guard by the gate, racks of weapons, shields on the wall, the stores; torches and braziers
    K.furn('armour', GX - 1.25, ZW + 0.65, { scale: 0.48 }); K.furn('armour', GX + 1.25, ZW + 0.65, { scale: 0.48 }); yield;
    K.furn('wrack', -3.4, ZW + 0.35, { scale: 0.5 }); K.furn('wrack', 5.2, ZW + 0.35, { scale: 0.5 }); K.prop('rack', -6.0, ZW + 0.3, { seed: 3 }); yield;
    K.furn('shield', -2.1, ZW + 0.02, { y: 1.3, scale: 0.5 }); K.furn('shield', 4.0, ZW + 0.02, { y: 1.3, scale: 0.5 }); K.furn('shield', 8.2, ZW + 0.02, { y: 1.3, scale: 0.5 }); yield;
    for (const [kd, x, z, r] of [['barrel', -8.4, -4.2, 0], ['barrel', -8.9, -3.8, 1], ['crate', 7.6, -4.1, 0.3], ['crate', 8.3, -3.9, -0.2], ['sacks', 9.2, -4.2, 0.5], ['bench', -5.0, -3.4, 0.1], ['crate', -12.4, -3.8, 0.4], ['barrel', 12.2, -3.6, 2]])
    { if (K.clear(x, z, 0.5)) K.prop(kd, x, z, { rot: r, seed: (x * 11) | 0, blob: kd === 'barrel' ? 0.2 : 0.28 }); yield; }
    K.furn('cask', -10.2, -4.1, { rot: 0.4, scale: 0.45 }); yield;
    K.sconce(-2.8, ZW + 0.005, { y: -0.1 }); K.sconce(4.8, ZW + 0.005, { y: -0.1 }); yield;
    K.prop('brazier', -4.6, -2.5, { seed: 3 }); K.prop('brazier', 7.4, -2.4, { seed: 4 }); yield;
    yield;
    // rubble under the gaps in the battlements, grass in the flagstones, mist in the ward
    for (const x of rub) for (let k = 0; k < 2; k++) { const z = ZW + 0.3 + R() * 0.7, r = 0.12 + R() * 0.2; if (!K.clear(x, z, r) || !K.seen(x)) continue; K.add(new T.Mesh(K.S.rbox(r * 1.6, r, r * 1.2, 0.03).clone(), wall), { at: [x + (R() - 0.5), r * 0.45, z], rot: R() * 3, merge: true, cast: true }); }
    K.prop('rubble', -7.0, -2.6, { seed: 5 }); K.prop('rubble', 10.4, -2.0, { seed: 6 }); yield;
    K.grass({ x0: -14, x1: 16, z0: ZW + 0.1, z1: 4, n: Math.round(9000 * K.q.grass), h: [0.06, 0.18], tint: [0.7, 0.78, 0.66], sun: [-0.45, 0.32, -1], sunCol: [0.6, 0.6, 0.9],
      dens: (x, z) => 0.15 + 0.85 * Math.max(0, fbm(N, x * 0.6, z * 0.6) - 0.45) * 2 });
    K.decals({ kind: 'stain', n: K.n(50), x0: -12, x1: 14, z0: ZW + 0.2, z1: 6, s: [0.7, 1.8], seed: 99 }); yield;
    K.mist({ y: 0.12, x0: -22, x1: 24, z0: -14, z1: -1.6, col: '180,186,214', opacity: 0.3, layers: 1 });
  }
};

/* The Temple Below - chanting, far down, getting closer: a temple cut deep in the rock, of the necromancers' violet stone with its
   runes in the walls. A broad stair goes down through the floor at the back into a great arch, and a sickly light comes up out of the
   dark below it. Columns stand along the hall, chains hang from the dark of the vault, an altar on its dais glimmers with candles, a
   circle of power burns on the floor, the cult's banners hang on the walls */
REGIONS.cultist = {
  name: 'The Temple Below',
  look: { fog: 0x0a0610, near: 3, far: 15 },
  build: function* (K) {
    const T = K.T, R = K.rng(101), ZW = -5.0, H = 13, X0 = -1.7, X1 = 2.7, Z1 = -2.5, CX = (X0 + X1) / 2;
    const wall = K.mat('necro', 'wall', { vc: true, tint: [0.36, 0.33, 0.4] }); yield;
    const rune = K.mat('necro', 'wall2', { vc: true, tint: [0.38, 0.34, 0.42] }); yield;
    const floor = K.mat('necro', 'floor2', { vc: true, tint: [0.5, 0.46, 0.54] }); yield;
    const rock = K.mat('necro', 'floor', { vc: true, tint: [0.42, 0.38, 0.46] }); yield;
    const fa = (x, z) => ramp((z - ZW) / 1.2, 0.45) * (1 + 0.6 * Math.exp(-((x - CX) ** 2) / 4 - ((z - Z1) ** 2) / 2));
    yield;
    // the floor, open at the back where the stair goes down
    K.ground({ mat: floor, x0: -26, x1: X0, z0: ZW, z1: 24, step: 0.5, uv: { s: 0.5 }, vary: 0.28, seed: 103, ao: fa });
    K.ground({ mat: floor, x0: X1, x1: 28, z0: ZW, z1: 24, step: 0.5, uv: { s: 0.5 }, vary: 0.28, seed: 103, ao: fa });
    K.ground({ mat: floor, x0: X0, x1: X1, z0: Z1, z1: 24, step: 0.5, uv: { s: 0.5 }, vary: 0.28, seed: 103, ao: fa });
    yield;
    // the stair: down from the floor's edge toward the wall, into the arch; parapets either side
    const SN = 9, SD = (Z1 - ZW) / SN;
    for (let i = 0; i < SN; i++) { const y = -0.2 * (i + 1), z1 = Z1 - SD * i, z0 = z1 - SD; K.block(floor, X0, -3, z0, X1, y, z1, () => 0.12 + 0.7 * Math.max(0, 1 - i / SN) ** 1.5); }
    K.block(rock, X0 - 0.3, -3, ZW, X0, 0.35, Z1, () => 0.4); K.block(rock, X1, -3, ZW, X1 + 0.3, 0.35, Z1, () => 0.4);
    yield;
    // the back wall, and the great arch the stair runs down into, its depths lit from below
    const AO = (u, y) => ramp((y + 2) / 0.4, 0.4) * (0.55 + 0.45 * Math.max(0.03, 1 - Math.max(0, y) / 8) ** 1.5);
    yield;
    // (the runes cut in panels low on the wall between plain courses; over them the plain stone climbs into the dark)
    for (let x = -26; x < 28; x += 2) if (x + 2 <= -2 || x >= 4) { const r = (x + 26) % 6 === 2; K.wall({ mat: r ? rune : wall, x0: x, x1: x + 2, z: ZW, h: r ? 2.4 : H, ao: AO }); if (r) K.wall({ mat: wall, x0: x, x1: x + 2, z: ZW, y0: 2.4, h: H - 2.4, ao: (u, y) => AO(u, y + 2.4) }); }
    K.archWall({ mat: wall, x0: -2, x1: 4, z: ZW, y0: -2, h: H + 2, cx: CX, w: X1 - X0 - 0.2, ah: 4.4, depth: 3.5, steps: 10, inAo: (u) => 0.1 + 0.6 * u + 0.6 * Math.exp(-(u * u) / 0.02), end: wall, ao: (u, y) => AO(u, y - 2), side: rock });
    yield;
    K.light(CX, -1.0, ZW - 1.6, 0x8ae05a, 2.2, 8, 0.15); K.glowAt(CX, -0.6, ZW - 2.6, 3.6, 0x9ae060, 0.55, true); K.glowAt(CX, 0.3, Z1 - 0.8, 3.2, 0x7ad050, 0.25, true);
    K.mist({ y: -1.1, x0: X0 - 0.2, x1: X1 + 0.2, z0: ZW - 3, z1: Z1, col: '150,220,120', opacity: 0.5, layers: 2 });
    yield;
    // the columns of the hall
    const CAO = (y) => ramp(y / 0.6, 0.5) * (0.55 + 0.45 * Math.max(0, 1 - y / 7));
    for (const x of [-12.4, -8.6, -4.8, 6.2, 10.0, 13.8]) if (K.seen(x)) K.column(rock, x, -3.4, 7.5, { r: 2.2, seed: (x * 5) | 0, ao: CAO });
    for (const x of [X0 - 0.95, X1 + 0.95]) K.column(rock, x, ZW + 0.5, 7.5, { r: 1.8, seed: 9, ao: CAO });
    yield;
    // the altar on its dais to the left, candles and candelabra; a giant's skull on a plinth to the right; the circle of power
    const AX = -6.8, AZ = -4.0;
    K.block(rock, AX - 1.3, 0, AZ - 0.8, AX + 1.3, 0.12, AZ + 0.9, () => 0.6); K.block(rock, AX - 1.0, 0.12, AZ - 0.7, AX + 1.0, 0.24, AZ + 0.6, () => 0.7);
    K.prop('shrine', AX, AZ - 0.1, { seed: 11, scale: 1.4, y: 0.24 }); yield;
    K.furn('candelabra', AX - 0.85, AZ + 0.1, { y: 0.24, scale: 0.42 }); K.furn('candelabra', AX + 0.85, AZ + 0.1, { y: 0.24, scale: 0.42 }); yield;
    K.light(AX, 1.0, AZ + 0.4, 0xffa050, 1.3, 5, 0.25);
    K.furn('tskull', 8.0, -4.0, { scale: 0.45, rot: -0.3 }); yield;
    for (const x of [-2.9, 4.0, -10.6, 11.8]) K.furn('banner', x, ZW + 0.01, { y: 1.2, scale: 0.6, tint: [0.45, 0.25, 0.75] }); yield;
    { const g = new T.PlaneGeometry(3.4, 3.4); g.rotateX(-Math.PI / 2); const m = new T.MeshBasicMaterial({ map: circleTex(T, 7), color: 0xb070ff, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      const me = new T.Mesh(g, m); me.renderOrder = 1; K.add(me, { at: [7.6, 0.01, -2.6], receive: false }); K.anim((t) => { m.opacity = 0.45 + 0.2 * Math.sin(t * 1.7); }); }
    K.light(7.6, 0.6, -2.6, 0xa060ff, 1.4, 5, 0.1);
    yield;
    // over the arch: the cult's great sigil, burning faintly in the stone, and its hangings either side
    { const g = new T.PlaneGeometry(4.2, 4.2); const m = new T.MeshBasicMaterial({ map: circleTex(T, 11), color: 0x7ad050, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.4 });
      const me = new T.Mesh(g, m); K.add(me, { at: [CX, 6.9, ZW + 0.03], receive: false }); K.anim((t) => { m.opacity = 0.32 + 0.1 * Math.sin(t * 0.9); }); }
    for (const x of [CX - 3.0, CX + 3.0]) K.furn('banner', x, ZW + 0.01, { y: 3.6, scale: 1.1, tint: [0.4, 0.22, 0.7] }); yield;
    yield;
    // candles along the walls and the altar, skulls, cobwebs
    const B = K.bones(); yield;
    for (const [x, z] of [[AX - 0.5, AZ + 0.45], [AX + 0.5, AZ + 0.45], [AX - 1.15, AZ + 0.75], [AX + 1.15, AZ + 0.75], [-3.8, ZW + 0.35], [-1.0 - 2, ZW + 0.4], [3.4 + 1, ZW + 0.35], [5.2, ZW + 0.4], [9.3, ZW + 0.35], [-9.8, ZW + 0.4]]) if (K.seen(x)) B.candles(x, z, Math.abs(z - AZ) < 1 && Math.abs(x - AX) < 1.5 ? (Math.abs(z - AZ) < 0.6 ? 0.24 : 0.12) : 0, (x * 31) | 0);
    for (let i = 0; i < K.n(8); i++) { const x = -11 + R() * 24, z = -4.5 + R() * 1.6; if (K.clear(x, z, 0.4) && (x < X0 - 0.5 || x > X1 + 0.5)) B.heap(x, z, R() * 6, 190 + i); }
    K.add(B.build(), { cast: false });
    K.prop('cobweb', -4.8, -3.6, { seed: 3 }); K.prop('skulls', 10.6, -3.0, { seed: 7 }); yield;
    yield;
    // chains hanging out of the dark of the vault
    const iron = K.metal({ col: 0x3a3640, spec: 0x242228, shine: 18, seed: 5 });
    for (const [x, z, l] of [[-3.4, -2.8, 4.5], [-0.9, -3.4, 6.5], [4.4, -3.0, 5], [5.6, -3.6, 7], [-6.0, -2.4, 6], [9.0, -2.8, 5.5], [-9.4, -3.0, 4.6]]) if (K.seen(x)) K.chain(x, 13, z, l, iron);
    K.motes({ n: K.n(120), x0: -4, x1: 5, z0: -5, z1: -1, y0: -1, y1: 3, col: 0xb8ff90, size: 0.025 });
  }
};

/* The Clockwork Mine - machines still digging for no one: a great stope hewn out of ore-veined rock, held up by timbering. A mine
   track runs along it behind the battle; a winding engine of meshing gears turns on its frame at the back with no hand at it, a
   second train of wheels grinds on the rock face; a smith's forge glows by its anvil; standing lanterns light it; a gallery of planks
   runs along the face high up, with a ladder; ore glitters in the rock, coal grit on the floor */
REGIONS.construct = {
  name: 'The Clockwork Mine',
  look: { fog: 0x100c09, near: 3, far: 17 },
  build: function* (K) {
    const T = K.T, R = K.rng(111), N = vnoise(113), ZB = -5.0;
    const RY = (x, z) => 8.6 + 1.6 * fbm(N, x * 0.22 + 20, z * 0.22) + Math.max(0, z) * 0.08;
    const dirt = K.mat('mine', 'floor', { vc: true, tint: [0.52, 0.46, 0.4] }); yield;
    const ore = K.mat('mine', 'wall2', { vc: true, tint: [0.52, 0.45, 0.4] }); yield;
    const wood = K.mat('mine', 'wood', { vc: true, tint: [0.6, 0.5, 0.4] }); yield;
    const stone = K.mat('mine', 'trim', { tint: [0.5, 0.45, 0.4] }); yield;
    const iron = K.metal({ col: 0x34363c, spec: 0x26282c, shine: 18, seed: 7 }), brass = K.metal({ col: 0x6e4c22, spec: 0x3a2c18, shine: 22, seed: 9 });
    K.ground({ mat: dirt, x0: -26, x1: 28, z0: ZB - 0.5, z1: 24, step: 0.5, uv: { s: 0.6, r: 0.5 }, vary: 0.32, seed: 115, ao: (x, z) => ramp((z - ZB) / 1.6, 0.45) });
    yield;
    // the rock face, hewn rough, veined with ore, climbing into the dark; the roof of the stope far up
    K.rockFace({ mat: ore, x0: -26, x1: 28, y0: -0.5, y1: 12, z: ZB, step: 0.4, uv: 0.5,
      dz: (x, y) => (fbm(N, x * 0.45, y * 0.45) - 0.5) * 1.3 + (fbm(N, x * 1.6 + 5, y * 1.6) - 0.5) * 0.3 - y * 0.05,
      ao: (x, y, d) => ramp((y + 0.4) / 0.8, 0.45) * Math.max(0.06, 1 - y / 10) ** 1.2 * Math.min(1.25, 0.7 + d * 0.55) });
    K.roof({ mat: ore, x0: -26, x1: 28, z0: ZB - 1.5, z1: 18, step: 0.9, uv: 0.5, y: RY, ao: () => 0.25 });
    yield;
    // the timbering: posts along the face under a running cap, struts, and frames across the stope at the sides
    const PX = [-14, -10.2, -6.4, -2.6, 4.6, 8.4, 12.2, 16];
    const WA = (x, y) => ramp(y / 0.4, 0.55) * 0.85;
    for (const x of PX) { if (!K.seen(x)) continue; K.block(wood, x - 0.13, 0, ZB + 0.25, x + 0.13, 2.9, ZB + 0.5, WA); }
    K.block(wood, -16, 2.9, ZB + 0.2, 18, 3.16, ZB + 0.55, () => 0.6);
    for (const x of PX) { if (!K.seen(x)) continue; for (const s of [-1, 1]) { const me = new T.Mesh(K.S.rbox(0.1, 0.9, 0.1, 0.015).clone(), wood); me.rotation.z = s * 0.7; K.add(me, { at: [x + s * 0.32, 2.62, ZB + 0.37], merge: true, cast: true }); } }
    for (const x of [-7.2, 8.0]) { K.block(wood, x - 0.13, 0, ZB + 0.2, x + 0.13, 3.2, ZB + 0.46, WA); K.block(wood, x - 0.13, 0, 1.6, x + 0.13, 3.2, 1.86, WA); K.block(wood, x - 0.15, 3.2, ZB + 0.15, x + 0.15, 3.48, 2.0, () => 0.55); }
    yield;
    // the gallery high on the face: planks on brackets, a rail, a ladder up to it
    const GY = 4.6;
    K.block(wood, -12, GY, ZB + 0.2, 14, GY + 0.08, ZB + 1.1, () => 0.5);
    for (let x = -12; x <= 14; x += 2.2) { if (!K.seen(x)) continue; K.block(wood, x - 0.06, GY + 0.08, ZB + 1.0, x + 0.06, GY + 0.95, ZB + 1.1, () => 0.55); const me = new T.Mesh(K.S.rbox(0.09, 1.2, 0.09, 0.015).clone(), wood); me.rotation.x = -0.75; K.add(me, { at: [x, GY - 0.45, ZB + 0.65], merge: true }); }
    K.block(wood, -12, GY + 0.86, ZB + 1.02, 14, GY + 0.95, ZB + 1.1, () => 0.6);
    { const LX = 10.6; for (const s of [-1, 1]) K.block(wood, LX + s * 0.22 - 0.04, 0, ZB + 1.15, LX + s * 0.22 + 0.04, GY + 0.9, ZB + 1.23, WA); for (let y = 0.3; y < GY + 0.6; y += 0.32) K.block(wood, LX - 0.22, y, ZB + 1.16, LX + 0.22, y + 0.05, ZB + 1.22, () => 0.6); }
    yield;
    // the track along the stope, behind the battle
    K.rails({ x0: -18, x1: 20, z: -2.95, gauge: 0.34, iron, wood });
    yield;
    // the winding engine at the back: meshing wheels on a frame, a drum and its rope going up into the dark; a train of wheels on the face
    const spin = [];
    const gear = (x, y, z, r, teeth, mat, sp, ph) => { const g = K.gear({ r, teeth, th: Math.max(0.06, r * 0.14), mat, spokes: r > 0.5 ? 6 : 4 }); g.position.set(x, y, z); g.rotation.z = ph || 0; K.add(g, { cast: true }); spin.push([g, sp, ph || 0]); return g; };
    const EX = 1.4, EZ = ZB + 0.95;
    for (const s of [-1, 1]) { K.block(wood, EX + s * 1.25 - 0.13, 0, EZ - 0.35, EX + s * 1.25 + 0.13, 3.4, EZ - 0.1, WA); K.block(wood, EX + s * 1.25 - 0.13, 0, EZ + 0.3, EX + s * 1.25 + 0.13, 3.4, EZ + 0.55, WA); }
    K.block(wood, EX - 1.5, 3.4, EZ - 0.38, EX + 1.5, 3.62, EZ + 0.58, () => 0.6);
    gear(EX - 0.35, 1.95, EZ + 0.62, 1.0, 36, brass, 0.25, 0); yield; gear(EX + 0.86, 1.4, EZ + 0.62, 0.42, 15, iron, -0.25 * 36 / 15, 0.2); yield;
    { const drum = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 0.9, 28, 1), wood); drum.rotation.x = Math.PI / 2; drum.position.set(EX - 0.35, 1.95, EZ + 0.1); K.add(drum, { cast: true });
      const ax = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.4, 16), iron); ax.rotation.x = Math.PI / 2; K.add(ax, { at: [EX - 0.35, 1.95, EZ + 0.3], merge: true }); }
    const rope = new T.MeshLambertMaterial({ color: 0x2e2618 });
    K.add(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, RY(EX, EZ) - 2.27, 6), rope), { at: [EX - 0.35 + 0.32, (RY(EX, EZ) + 2.27) / 2 - 0.3, EZ + 0.1], merge: true });
    gear(-9.0, 3.9, ZB + 0.75, 0.7, 26, iron, 0.18, 0); yield; gear(-8.05, 3.38, ZB + 0.8, 0.36, 13, brass, -0.18 * 26 / 13, 0.1); gear(-9.95, 3.1, ZB + 0.8, 0.3, 11, brass, -0.18 * 26 / 11, 0.3); yield;
    K.anim((t) => { for (const [g, sp, ph] of spin) { g.rotation.z = ph + t * sp; g.updateMatrixWorld(true); } });
    yield;
    // the smithy: forge and anvil, and the stores
    K.forge(-5.2, -3.9, { rot: 0.25, stone, wood, iron }); yield;
    K.anvil(-3.9, -3.3, { rot: -0.4, wood, iron }); yield;
    for (const [kd, x, z, r] of [['cask', 6.2, -4.2, 0], ['cask', 6.7, -3.9, 1.4], ['crate', 9.6, -3.7, 0.3], ['sacks', 10.2, -4.3, 0.7], ['crate', -11.6, -3.6, -0.2], ['rubble', 12.8, -2.4, 0], ['heap', -13.4, -2.8, 0]])
    { if (K.clear(x, z, 0.5)) { if (kd === 'cask') K.furn('cask', x, z, { rot: r, scale: 0.42 }); else K.prop(kd, x, z, { rot: r, seed: (x * 17) | 0, blob: kd === 'crate' ? 0.28 : 0 }); } yield; }
    yield;
    // ore: heaps of broken rock at the face, crystals of it glittering
    const cg = K.S.crystal(), oreM = new T.MeshPhongMaterial({ color: 0x6a4e1c, emissive: 0x3a2008, specular: 0xffe0a0, shininess: 90 }), oreB = new T.MeshPhongMaterial({ color: 0x2e5470, emissive: 0x0a2438, specular: 0xd0f0ff, shininess: 90 }); yield;
    for (let i = 0; i < K.n(18); i++) {
      const x = -13 + R() * 27, z = ZB + 0.7 + R() * 1.4, r = 0.18 + R() * 0.4; if (!K.clear(x, z, r)) continue;
      K.add(K.boulder(r, 210 + i, { color: R() < 0.5 ? '#6a5a4a' : '#7a6a58' }), { at: [x, r * 0.15, z], rot: R() * 6, scale: [1, 0.65, 1], cast: true, merge: true });
      for (let k = 0; k < 3; k++) { const me = new T.Mesh(cg, i % 3 ? oreM : oreB); me.rotation.set((R() - 0.5) * 1.4, R() * 6, (R() - 0.5) * 1.4); K.add(me, { at: [x + (R() - 0.5) * r, r * 0.4 + R() * r * 0.3, z + (R() - 0.5) * r], scale: 1.2 + R() * 1.4, merge: true }); }
    }
    for (let i = 0; i < K.n(26); i++) { const x = -13 + R() * 27, y = 0.4 + R() * 3.6, z = ZB + 0.06 + (fbm(N, x * 0.45, y * 0.45) - 0.5) * 1.3 + (fbm(N, x * 1.6 + 5, y * 1.6) - 0.5) * 0.3 - y * 0.05; const me = new T.Mesh(cg, i % 3 ? oreM : oreB); me.rotation.set(Math.PI / 2 + (R() - 0.5), R() * 6, (R() - 0.5)); K.add(me, { at: [x, y, z], scale: 1 + R() * 1.6, merge: true }); }
    yield;
    // lanterns standing along the track, the floor's grit, dust in the air
    K.furn('lamppost', -1.8, -3.7, { scale: 0.5 }); K.furn('lamppost', 5.4, -3.6, { scale: 0.5 }); K.furn('lamppost', 13.2, -3.4, { scale: 0.5 }); yield;
    K.light(-1.62, 0.95, -3.5, 0xffb060, 1.3, 6, 0.08); K.light(5.58, 0.95, -3.4, 0xffb060, 1.3, 6, 0.08);
    K.decals({ kind: 'ash', n: K.n(70), x0: -12, x1: 14, z0: ZB + 0.4, z1: 6, s: [0.6, 1.6], seed: 117 }); yield;
    K.decals({ kind: 'stain', n: K.n(30), x0: -12, x1: 14, z0: ZB + 0.4, z1: 6, s: [0.8, 2], seed: 119 }); yield;
    K.motes({ n: K.n(180), x0: -7, x1: 8, z0: -4.5, z1: 1.5, y0: 0.2, y1: 5, col: 0xffd0a0, size: 0.026 });
  }
};

// ------------------------------------------------------------------ the manager
function create(o) {
  const T = window.THREE, D3 = window.DC3D;
  if (!T || !D3 || !D3.scenery) return null;
  o = o || {};
  const S = D3.scenery, scene = o.scene;
  let Q = QUALITY[o.quality] || QUALITY.medium;
  const TIME = { value: 0 };   // the clock every living touch reads (one uniform object shared by their shaders)
  // the pooled lights: always there, dark when no region uses them
  const pool = [];
  for (let i = 0; i < LIGHTS; i++) { const L = new T.PointLight(0xffa860, 0, 6, 1.6); L.name = 'idle:sceneryLight' + i; scene.add(L); pool.push({ L, used: false, base: 0, fl: 0, ph: i * 1.7 }); }
  // the air: set once (fog on or off rebuilds every shader), pushed out of reach while no diorama shows
  const fog = new T.Fog(0x000000, 1e4, 2e4); scene.fog = fog;
  const bg = new T.Color(0x000000);
  let cur = null;              // { key, root, anims, it, t0, ms, done, token }
  let token = 0, ready = false, disposed = false, T0 = 0, camRef = null;

  function freeCurrent() {
    if (!cur) return;
    for (const p of pool) { p.used = false; p.base = 0; p.L.intensity = 0; }
    if (cur.root) { try { S.release(cur.root); } catch (e) { console.warn('scenery: release ' + (e && e.message || e)); } }
    cur = null; ready = false; fog.near = 1e4; fog.far = 2e4;
  }
  function start(key) {
    freeCurrent();
    const reg = REGIONS[key]; if (!reg) { cur = { key, root: null, done: true, none: true }; return; }
    const root = new T.Group(); root.name = 'idle:scenery:' + key;
    cur = { key, reg, root, anims: [], bins: {}, objects: 0, t0: performance.now(), ms: 0, maxStep: 0, compileMs: 0, done: false, token: ++token };
    const K = kit(cur);
    try { cur.it = reg.build(K); } catch (e) { console.warn('scenery: ' + key + ': ' + (e && e.message || e)); cur.done = true; cur.failed = true; }
    bg.setHex(reg.look.fog); fog.color.setHex(reg.look.fog);
  }
  function step(R) {
    if (!cur || cur.done || !cur.it) return;
    const t0 = performance.now();
    try {
      while (performance.now() - t0 < BUDGET) { const t1 = performance.now(), r = cur.it.next(), d = performance.now() - t1; if (d > cur.maxStep) { cur.maxStep = d; cur.maxAt = cur.steps; } (cur.log || (cur.log = [])).push(Math.round(d)); cur.steps = (cur.steps || 0) + 1; if (r.done) { if (!cur.joining) { cur.joining = true; cur.it = joinStill(cur); continue; } cur.done = true; break; } }
    } catch (e) { console.warn('scenery: ' + cur.key + ': ' + (e && e.stack || e)); cur.done = true; cur.failed = true; }
    cur.ms += performance.now() - t0;
    if (cur.done && !cur.failed) finish(R);
  }
  // the shaders are compiled before the diorama goes in (in parallel where the card can: its programs are asked for, then waited on
  // a frame at a time), so showing it never stalls a frame. (three's own compileAsync trips on a material with no program yet.)
  function finish(R) {
    const c = cur;
    if (R && camRef) { try { const t0 = performance.now(); c.wait = [...R.compile(c.root, camRef, scene)]; c.compileMs = performance.now() - t0; c.waitT = performance.now(); return; } catch (e) { console.warn('scenery: compile ' + (e && e.message || e)); } }
    show(c);
  }
  // everything that never moves, joined by material: the stone pieces marked merge, and the parts of furnishings and torches
  // (a moving piece - a flame, a swinging chain - is marked idleMoves and left alone with all under it)
  function* joinStill(c) {   // (a step per material's merge: a step of the build, so it never holds one frame long)
    c.root.updateMatrixWorld(true);
    const bins = c.bins;
    const still = (m) => m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && m.material && !Array.isArray(m.material) && !m.material.isShaderMaterial
      && m.geometry.attributes.normal && !m.geometry.morphAttributes.position && !m.userData.dcNoJoin   // (groups: one material draws them all)
      && Object.keys(m.geometry.attributes).every(a => a === 'position' || a === 'normal' || a === 'uv' || a === 'color');
    for (const ch of c.root.children) {
      if (!ch.userData.idleJoin) continue;
      (function walk(o) { if (o.userData.idleMoves) return; if (o !== ch && still(o)) { const k = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '') + (o.geometry.attributes.color ? 'v' : '') + (o.geometry.attributes.uv ? 'u' : '');
        (bins[k] || (bins[k] = [])).push(o); } for (const x of o.children.slice()) walk(x); })(ch);
    }
    yield; for (const k in bins) { const L = bins[k]; if (L.length > 1) { c.root.add(mergeMeshes(T, L)); yield; } }
    c.bins = {};
  }
  function show(c) { scene.add(c.root); c.root.updateMatrixWorld(true); c.root.matrixWorldAutoUpdate = false; ready = true; c.wait = null; c.buildMs = Math.round(performance.now() - c.t0); }
  function waiting(R) {
    const c = cur; if (!c || !c.wait) return;
    const ok = c.wait.every(m => { const p = R.properties.get(m).currentProgram; return !p || !p.isReady || p.isReady(); });
    if (ok || performance.now() - c.waitT > 4000) show(c);
  }

  // ---------------------------------------------------------------- the kit
  function kit(c) {
    const root = c.root;
    const own = (obj, o2) => {
      o2 = o2 || {};
      if (o2.at) obj.position.set(o2.at[0], o2.at[1], o2.at[2]);
      if (o2.rot !== undefined) obj.rotation.y = o2.rot;
      if (o2.scale !== undefined) { if (Array.isArray(o2.scale)) obj.scale.set(o2.scale[0], o2.scale[1], o2.scale[2]); else obj.scale.setScalar(o2.scale); }
      const cast = !!o2.cast && Q.shadows, recv = o2.receive !== false && Q.shadows;
      obj.traverse(m => { if (m.isMesh || m.isInstancedMesh) { m.castShadow = cast && !(m.material && m.material.transparent); m.receiveShadow = recv;
        if (m.material && m.material.vertexColors && !m.geometry.attributes.color && m.geometry.attributes.position) aoAttr(T, m.geometry, () => 1); } });   // (a shaded stone on a piece with no shading of its own: white, not black)
      root.add(obj); c.objects++;
      if (o2.merge && obj.isMesh) { const k = obj.material.uuid + (obj.castShadow ? 'c' : '') + (obj.geometry.attributes.color ? 'v' : ''); (c.bins[k] || (c.bins[k] = [])).push(obj); }
      return obj;
    };
    const K = {
      T, S, q: Q, lane: LANE,
      n: (x) => x > 0 ? Math.max(1, Math.round(x * Q.density)) : 0,
      rng,
      seen: (x) => Math.abs(x - 0.5) < SEEN,
      clear(x, z, r) {
        r = r || 0;
        if (x + r > LANE.x0 && x - r < LANE.x1 && z + r > LANE.z0 && z - r < LANE.z1 + 0.6) return false;   // the lane
        if (z - r > LANE.z1 && x + r > LANE.x0 - 1.5 && x - r < LANE.x1 + 1.5) return false;                // between it and the camera
        return true;
      },
      mat(theme, part, o2) {
        o2 = o2 || {}; const m = S.material(theme, part, o2);
        if (o2.tint) m.color.setRGB(o2.tint[0], o2.tint[1], o2.tint[2]);
        for (const k of ['map', 'normalMap', 'specularMap']) if (m[k]) m[k].anisotropy = 8;
        return m;
      },
      add: own,
      ground(g) {
        const st = g.step || 0.5, nx = Math.max(1, Math.round((g.x1 - g.x0) / st)), nz = Math.max(1, Math.round((g.z1 - g.z0) / st));
        const geo = new T.PlaneGeometry(g.x1 - g.x0, g.z1 - g.z0, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((g.x0 + g.x1) / 2, 0, (g.z0 + g.z1) / 2);
        const P = geo.attributes.position, U = geo.attributes.uv, us = g.uv ? g.uv.s || 1 : 1, ur = g.uv ? g.uv.r || 0 : 0, uc = Math.cos(ur) * us, un = Math.sin(ur) * us;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (g.height) P.setY(i, g.height(x, z)); U.setXY(i, x * uc - z * un, -(x * un + z * uc)); }
        geo.computeVertexNormals();
        // (vary: broad patches lighter and darker, so a tiled floor seen large does not read as rows)
        const VN = g.vary ? vnoise(g.seed || 7) : null;
        aoAttr(T, geo, (x, y, z) => (g.ao ? g.ao(x, z) : 1) * (VN ? 1 - g.vary + g.vary * 2 * fbm(VN, x * 0.35, z * 0.35) : 1));
        const m = new T.Mesh(geo, g.mat); m.name = 'idle:ground'; return own(m, { receive: true });
      },
      wall(w) {
        const y0 = w.y0 || 0, L = w.x1 - w.x0, rows = [0, 0.14, 0.3]; for (let y = 0.5; y < w.h; y += 0.5) rows.push(y); rows.push(w.h);
        const ys = [...new Set(rows.filter(y => y <= w.h))].sort((a, b) => a - b), cols = Math.max(1, Math.round(L * 3));
        const pos = [], uv = [], idx = [];
        for (let j = 0; j < ys.length; j++) for (let i = 0; i <= cols; i++) { const x = w.x0 + L * i / cols; pos.push(x, y0 + ys[j], w.z); uv.push(x, y0 + ys[j]); }
        for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
        if (!w.noAo) aoAttr(T, geo, (x, y) => w.ao ? w.ao(x - w.x0, y - y0, x) : 1);
        const m = new T.Mesh(geo, w.mat); m.name = 'idle:wall'; return own(m, { receive: true, merge: true });
      },
      archWall(w) {
        const y0 = w.y0 || 0, sh = new T.Shape(); sh.moveTo(w.x0, y0); sh.lineTo(w.x1, y0); sh.lineTo(w.x1, y0 + w.h); sh.lineTo(w.x0, y0 + w.h); sh.closePath();
        const arch = S.arch(w.w, w.ah), pts = arch.getPoints(16).map(p => new T.Vector2(p.x + w.cx, p.y + y0));
        sh.holes.push(new T.Path(pts.slice().reverse()));
        const geo = new T.ShapeGeometry(sh, 16); geo.translate(0, 0, w.z);
        const U = geo.attributes.uv, P = geo.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, P.getX(i), P.getY(i));
        aoAttr(T, geo, (x, y) => w.ao ? w.ao(x - w.x0, y - y0, x) : 1);
        own(new T.Mesh(geo, w.mat), { receive: true, merge: true });
        // the passage beyond: its sides, its vault and its floor in the same stone, falling to black
        const d = w.depth || 1.5, side = w.side || w.mat, ext0 = new T.ExtrudeGeometry(arch, { depth: d, steps: w.steps || 1, bevelEnabled: false, curveSegments: 16 });
        const ext = ext0.index ? ext0.toNonIndexed() : ext0, sg = ext.groups.find(q => q.materialIndex === 1) || { start: 0, count: ext.attributes.position.count };
        const EP = ext.attributes.position, EN = ext.attributes.normal, pp = [], nn = [], uu = [];
        for (let i = sg.start; i < sg.start + sg.count; i += 3) for (const k of [0, 2, 1]) {   // (the walls of the extrusion only, wound and lit from inside)
          const j = i + k, x = EP.getX(j), y = EP.getY(j), z = EP.getZ(j), ny = -EN.getY(j);
          pp.push(x + w.cx, y + y0, z + w.z - d); nn.push(-EN.getX(j), ny, -EN.getZ(j)); uu.push(Math.abs(ny) > 0.5 ? x : z, Math.abs(ny) > 0.5 ? z : y);
        }
        if (ext !== ext0) ext0.dispose(); ext.dispose();
        const ix = new T.BufferGeometry(); ix.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); ix.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); ix.setAttribute('uv', new T.Float32BufferAttribute(uu, 2));
        const inAo = w.inAo || ((u) => 0.06 + 0.75 * Math.pow(u, 1.6));   // (u: 0 at the far end, 1 at the mouth)
        aoAttr(T, ix, (x, y, z) => inAo(Math.max(0, Math.min(1, (z - (w.z - d)) / d)), y - y0));
        own(new T.Mesh(ix, side), { receive: true, merge: true });
        // its far end: black, or (w.end, a material) a wall where the passage turns away
        if (w.end) K.wall({ mat: w.end, x0: w.cx - w.w / 2 - 0.05, x1: w.cx + w.w / 2 + 0.05, z: w.z - d + 0.01, y0, h: w.ah + 0.1, ao: (u, y) => inAo(0, y) });
        else if (w.open) { /* (a gate: the land beyond shows through) */ }
        else { const back = new T.Mesh(new T.PlaneGeometry(w.w + 0.2, w.ah + 0.2), new T.MeshBasicMaterial({ color: 0x000000 })); back.position.set(w.cx, y0 + w.ah / 2, w.z - d + 0.01); own(back, { receive: false }); }
        // a frame of trim round the arch
        const ring = S.arch(w.w + 0.3, w.ah + 0.18); ring.holes.push(new T.Path(S.arch(w.w, w.ah).getPoints(16).map(p => new T.Vector2(p.x, p.y + 0.0001)).reverse()));
        const rg = new T.ExtrudeGeometry(ring, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 16 });
        { const P3 = rg.attributes.position, U3 = rg.attributes.uv; for (let i = 0; i < U3.count; i++) U3.setXY(i, P3.getX(i) * 1.5, P3.getY(i) * 1.5); }
        rg.translate(w.cx, y0, w.z); aoAttr(T, rg, (x, y) => ramp((y - y0) / 0.25, 0.55) * (w.ao ? Math.min(1.2, w.ao(x - w.x0, y - y0, x) * 1.15) : 1));
        own(new T.Mesh(rg, side), { cast: true, merge: true });
      },
      block(mat, x0, y0, z0, x1, y1, z1, ao) {
        const geo = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, 1, Math.max(1, Math.ceil((y1 - y0) / 0.5)), 1); geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
        for (let i = 0; i < U.count; i++) { const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)); U.setXY(i, nx > 0.5 ? P.getZ(i) : P.getX(i), ny > 0.5 ? P.getZ(i) : P.getY(i)); }
        aoAttr(T, geo, (x, y) => ao ? ao(x, y) : ramp((y - y0) / 0.25, 0.5));
        return own(new T.Mesh(geo, mat), { cast: true, merge: true });
      },
      prop(kind, x, z, p) {
        p = p || {}; if (!K.seen(x)) return null;
        const g = S.prop(kind, p.seed || 1, { rot: p.rot || 0 });
        if (p.cold) g.traverse(m => { const mt = m.material; if (!mt) return; if (mt.isMeshBasicMaterial && mt.color && mt.blending === T.AdditiveBlending) { const k = mt.color.r > mt.color.b ? 1 : 0; if (k) { const c2 = mt.clone(); c2.color.setRGB(mt.color.b * 0.6, mt.color.g * 0.8, mt.color.r); m.material = c2; } } if (mt.isSpriteMaterial) { const c2 = mt.clone(); c2.color.setRGB(0.45, 0.6, 1); m.material = c2; } if (mt.emissive && mt.emissive.r > mt.emissive.b * 2) { const c2 = mt.clone(); c2.emissive.setRGB(0.18, 0.3, 0.9); m.material = c2; } });
        own(g, { at: [x, p.y || 0, z], rot: p.rot, scale: p.scale, cast: true }); g.userData.idleJoin = true;
        if (g.userData.anim || g.userData.near) g.userData.idleMoves = true;
        if (p.blob && !Q.shadows && D3.blob) { const b = D3.blob(p.blob); b.position.set(x, 0.006, z); root.add(b); }   // (its material is the figures' own: release() spares it)
        const ud = g.userData, ph = (p.seed || 1) * 1.37;
        if (ud.anim) c.anims.push((t) => { ud.anim(t, ph); g.updateMatrixWorld(true); });     // (the diorama's matrices are frozen: what moves updates its own)
        if (ud.near) c.anims.push((t, dt) => { ud.near(t, ph, 9, dt); g.updateMatrixWorld(true); });
        if (kind === 'brazier' && p.light !== false) K.light(x, 0.95, z, p.cold ? 0x8a9cff : 0xff8a3a, p.cold ? 1.1 : 1.3, p.cold ? 8 : 6, p.cold ? 0.2 : 0.3);
        return g;
      },
      sconce(x, z, p) {
        p = p || {}; if (!K.seen(x)) return null;
        const g = S.sconce(); g.position.set(x, p.y || 0, z); g.rotation.y = p.face || 0; own(g, { cast: true }); g.userData.idleJoin = true;
        // (the game's flame sized for a torch seen across a hall: 0.36 high, burning in the cup)
        const fl = g.userData.flame, fs = p.flame || 1.6; fl.userData.idleMoves = true; fl.position.y -= 0.03; const ph = x * 3.1, lp = g.userData.light.clone(); g.updateMatrixWorld(true); lp.applyMatrix4(g.matrixWorld);
        c.anims.push((t) => { fl.scale.set(fs * (0.9 + 0.12 * Math.sin(t * 13 + ph)), fs * (0.85 + 0.25 * Math.sin(t * 9.7 + ph * 2) + 0.08 * Math.sin(t * 23 + ph)), fs * (0.9 + 0.12 * Math.cos(t * 11 + ph))); fl.rotation.y = t * 2; fl.updateMatrixWorld(true); });
        // its glow: a hot core round the flame and the light it throws on the wall round it
        const gt = glowTex(T, 'rgba(255,210,150,1)', 'rgba(255,140,50,0.3)');
        const core = new T.Sprite(new T.SpriteMaterial({ map: gt, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9, color: 0xffc070 }));
        core.position.copy(lp); core.position.y -= 0.02; core.position.z += 0.05; core.scale.setScalar(0.42); root.add(core);
        const glow = new T.Sprite(new T.SpriteMaterial({ map: gt, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }));
        glow.position.copy(lp); glow.position.z -= 0.08; glow.scale.setScalar(1.7); root.add(glow);
        c.anims.push((t) => { const k = Math.sin(t * 15 + ph) * 0.6 + Math.sin(t * 23.7 + ph * 1.3) * 0.4; glow.material.opacity = 0.55 + 0.1 * k; core.material.opacity = 0.85 + 0.15 * k; });
        if (p.light !== false) K.light(lp.x + Math.sin(p.face || 0) * 0.35, lp.y, lp.z + Math.cos(p.face || 0) * 0.35, 0xff9a48, p.lightK || 2.4, p.lightD || 6.5, 0.22);
        return g;
      },
      light(x, y, z, col, intensity, distance, flicker) {
        const p = pool.find(q => !q.used); if (!p) return null;
        p.used = true; p.L.position.set(x, y, z); p.L.color.setHex(col); p.base = intensity; p.L.intensity = intensity; p.L.distance = distance || 6; p.L.decay = 1.6; p.fl = flicker || 0;
        return p;
      },
      trees(list, o2) { return S.trees(list, o2); },
      boulder(r, seed, o2) { return S.boulder(r, seed, o2); },
      graves(L) { return S.graves(L); },
      bones() { return S.bones(); },
      grass(g) {
        // the land's own blades (DC3D.scenery.grass): placed by the density map, never in front of the battle, a sparse short stubble in the lane
        const R = rng(Math.floor(g.x0 * 31 + g.z0 * 17 + g.n) | 0), want = g.n | 0, A = new Float32Array(want * 4), B = new Float32Array(want * 4);
        const h0 = g.h ? g.h[0] : 0.1, h1 = g.h ? g.h[1] : 0.22, w0 = g.w ? g.w[0] : 0.0072, w1 = g.w ? g.w[1] : 0.013;
        let n = 0, tries = 0;
        while (n < want && tries++ < want * 6) {
          const x = g.x0 + R() * (g.x1 - g.x0), z = g.z0 + R() * (g.z1 - g.z0), d = g.dens ? g.dens(x, z) : 1;
          if (d <= 0 || R() > d) continue;
          if (z > LANE.z1 && x > -9 && x < 10) continue;                                   // nothing between the camera and the battle
          const inLane = x > LANE.x0 - 0.3 && x < LANE.x1 + 0.3 && z > LANE.z0 - 0.3;
          if (inLane && R() > 0.25) continue;
          const sz = 0.32 + R() * 0.42 * (1 + R()), hh = inLane ? 0.03 + R() * 0.05 : h0 + (h1 - h0) * R() * (0.5 + 0.5 * R());
          A[n * 4] = x; A[n * 4 + 1] = g.y ? g.y(x, z) : 0; A[n * 4 + 2] = z; A[n * 4 + 3] = R();
          B[n * 4] = hh; B[n * 4 + 1] = w0 + (w1 - w0) * R(); B[n * 4 + 2] = R() * 6.283; B[n * 4 + 3] = sz * (g.lean || 0.55);
          n++;
        }
        if (!n) return null;
        const m = S.grass(A.slice(0, n * 4), B.slice(0, n * 4), { tint: g.tint, sun: g.sun, sunCol: g.sunCol });
        m.name = 'idle:grass'; return own(m, { cast: false, receive: true });
      },
      water(w) {
        const geo = new T.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate((w.x0 + w.x1) / 2, w.y || 0, (w.z0 + w.z1) / 2);
        const U = geo.attributes.uv, P = geo.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, P.getX(i) / 3, -P.getZ(i) / 3);
        const n2 = rippleTex(T, w.seed || 13), cl = w.col || [0.06, 0.08, 0.07];
        const m = new T.MeshPhongMaterial({ color: new T.Color(cl[0], cl[1], cl[2]), specular: new T.Color(0.55, 0.6, 0.55), shininess: 90, normalMap: n2, normalScale: new T.Vector2(0.35, 0.35),
          transparent: w.opacity !== undefined, opacity: w.opacity !== undefined ? w.opacity : 1, depthWrite: w.opacity === undefined });
        if (w.spec) m.specular.setRGB(w.spec[0], w.spec[1], w.spec[2]);
        c.anims.push((t) => { n2.offset.set(t * 0.004, t * 0.009); });
        const me = new T.Mesh(geo, m); me.name = 'idle:water'; return own(me, { receive: true });
      },
      mist(w) {
        for (let l = 0; l < (w.layers || 1); l++) {
          const tex = cloudTex(T, 17 + l * 31 + Math.round(w.y * 100), w.col || '220,225,230');
          const geo = new T.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate((w.x0 + w.x1) / 2, (w.y || 0.1) + l * 0.09, (w.z0 + w.z1) / 2);
          const U = geo.attributes.uv, P = geo.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, P.getX(i) / 7, -P.getZ(i) / 7);
          tex.repeat.set(1, 1);
          const m = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: (w.opacity || 0.4) * (l ? 0.7 : 1), fog: true });
          const me = new T.Mesh(geo, m); me.renderOrder = 2; me.name = 'idle:mist'; own(me, { receive: false });
          const sp = (l ? -1 : 1) * (0.006 + l * 0.003);
          c.anims.push((t) => { tex.offset.set(t * sp, t * sp * 0.4); });
        }
      },
      sky(s) {
        const m = new T.ShaderMaterial({
          uniforms: { top: { value: new T.Color(s.top) }, hor: { value: new T.Color(s.horizon) }, moon: { value: new T.Vector3().fromArray(s.moon || [0, -1, 0]).normalize() }, moonCol: { value: new T.Color(s.moonCol || 0) } },
          vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: 'uniform vec3 top, hor, moon, moonCol; varying vec3 vD; void main(){ float h = clamp(vD.y*3.5, 0.0, 1.0); vec3 c = mix(hor, top, sqrt(h)); float m = dot(normalize(vD), moon);'
            + ' c += moonCol*(smoothstep(0.9993, 0.9996, m) + pow(max(m, 0.0), 260.0)*0.35 + pow(max(m, 0.0), 24.0)*0.08); gl_FragColor = vec4(c, 1.0); }',
          side: T.BackSide, depthWrite: false, fog: false
        });
        const me = new T.Mesh(new T.SphereGeometry(60, 32, 16), m); me.renderOrder = -20; me.frustumCulled = false; me.name = 'idle:sky';
        c.sky = me; own(me, { receive: false });
      },
      skyline(s) {
        const tex = S.horizon(s.kind || 'trees', s.seed || 7), r = s.r || 44, h = s.h || 7;
        const geo = new T.CylinderGeometry(r, r, h, 96, 1, true); geo.translate(0, h / 2 - 0.4, 0);
        tex.repeat.x = 2; tex.anisotropy = 8;
        const m = new T.MeshBasicMaterial({ map: tex, color: new T.Color(s.col || 0x202820).convertSRGBToLinear(), transparent: true, side: T.BackSide, fog: false, depthWrite: false, toneMapped: false });
        const me = new T.Mesh(geo, m); me.renderOrder = -9 - (s.layer || 0); me.frustumCulled = false; me.name = 'idle:skyline'; (c.rings || (c.rings = [])).push(me); own(me, { receive: false });
      },
      motes(w) {
        const n = w.n | 0; if (!n) return;
        const R = rng(n * 7 + 3), p = new Float32Array(n * 3), s = new Float32Array(n);
        for (let i = 0; i < n; i++) { p[i * 3] = w.x0 + R() * (w.x1 - w.x0); p[i * 3 + 1] = w.y0 + R() * (w.y1 - w.y0); p[i * 3 + 2] = w.z0 + R() * (w.z1 - w.z0); s[i] = R() * 100; }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p, 3)); geo.setAttribute('aS', new T.BufferAttribute(s, 1));
        const m = new T.ShaderMaterial({
          uniforms: { uT: TIME, uCol: { value: new T.Color(w.col || 0xffffff) }, uSize: { value: (w.size || 0.03) }, uH: { value: 600 }, uMap: { value: glowTex(T, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.4)') } },
          vertexShader: 'attribute float aS; uniform float uT, uSize, uH; varying float vA; void main(){ vec3 q = position; float t = uT*0.12 + aS;'
            + ' q.x += sin(t*1.3)*0.25 + sin(t*0.37)*0.4; q.y += sin(t*0.9 + aS)*0.18; q.z += cos(t*1.1)*0.25; vec4 mv = modelViewMatrix*vec4(q, 1.0);'
            + ' vA = (0.5 + 0.5*sin(uT*0.7 + aS*3.0))*clamp(1.0 - (-mv.z - 4.0)/22.0, 0.15, 1.0); gl_PointSize = uSize*uH/-mv.z; gl_Position = projectionMatrix*mv; }',
          fragmentShader: 'uniform vec3 uCol; uniform sampler2D uMap; varying float vA; void main(){ vec4 c = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uCol*c.a*vA, 1.0); }',
          transparent: true, depthWrite: false, blending: T.AdditiveBlending
        });
        const pts = new T.Points(geo, m); pts.frustumCulled = false; pts.name = 'idle:motes'; c.motes = m; own(pts, { receive: false });
      },
      shaft(s) {
        const c2 = canvas(64, 256), x = c2.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 64, 256); const g2 = x.createLinearGradient(0, 0, 64, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.3, 'rgba(0,0,0,0)'); g2.addColorStop(0.7, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)');
        x.globalCompositeOperation = 'destination-out'; x.fillStyle = g2; x.fillRect(0, 0, 64, 256);
        const tex = new T.CanvasTexture(c2), m = new T.MeshBasicMaterial({ map: tex, color: s.col || 0xffffff, transparent: true, opacity: s.opacity || 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
        for (let i = 0; i < 2; i++) {
          const me = new T.Mesh(new T.PlaneGeometry(s.w || 2, s.h || 6), m); me.position.set(s.x, (s.h || 6) / 2, s.z); me.rotation.set(0, i * 1.1 - 0.4, s.tilt || 0); me.renderOrder = 3; own(me, { receive: false });
        }
        c.anims.push((t) => { m.opacity = (s.opacity || 0.1) * (0.85 + 0.15 * Math.sin(t * 0.4)); });
      },
      wisp(x, y, z, col) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,255,255,1)', 'rgba(160,255,200,0.35)'), color: col, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
        sp.scale.setScalar(0.45); sp.position.set(x, y, z); own(sp, { receive: false });
        const L = K.light(x, y, z, col, 0.7, 4.5, 0.15), ph = x * 1.7 + z;
        c.anims.push((t) => { const yy = y + Math.sin(t * 1.3 + ph) * 0.12, xx = x + Math.sin(t * 0.37 + ph) * 0.4, zz = z + Math.cos(t * 0.29 + ph) * 0.3; sp.position.set(xx, yy, zz); sp.updateMatrixWorld(); sp.material.opacity = 0.75 + 0.25 * Math.sin(t * 5 + ph); if (L) L.L.position.set(xx, yy, zz); });
      },
      anim(fn) { c.anims.push(fn); },  // (fn moves things? call their updateMatrixWorld(true): the diorama's matrices are frozen once shown)
      // a surface facing down (a cave's roof, a vault): o { mat, x0, x1, z0, z1, step, y(x, z), ao(x, z), uv }
      roof(g) {
        const st = g.step || 0.6, nx = Math.max(1, Math.round((g.x1 - g.x0) / st)), nz = Math.max(1, Math.round((g.z1 - g.z0) / st));
        const geo = new T.PlaneGeometry(g.x1 - g.x0, g.z1 - g.z0, nx, nz); geo.rotateX(Math.PI / 2); geo.translate((g.x0 + g.x1) / 2, 0, (g.z0 + g.z1) / 2);
        const P = geo.attributes.position, U = geo.attributes.uv, us = g.uv || 1;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, g.y(x, z)); U.setXY(i, x * us, z * us); }
        geo.computeVertexNormals(); aoAttr(T, geo, (x, y, z) => g.ao ? g.ao(x, z, y) : 1);
        const m = new T.Mesh(geo, g.mat); m.name = 'idle:roof'; return own(m, { receive: true, merge: true });
      },
      // an upright face toward +z, roughened: o { mat, x0, x1, y0, y1, z, dz(x, y) its bulge toward +z, step, ao(x, y, dz), uv }
      rockFace(g) {
        const st = g.step || 0.4, nx = Math.max(1, Math.round((g.x1 - g.x0) / st)), ny = Math.max(1, Math.round((g.y1 - g.y0) / st));
        const geo = new T.PlaneGeometry(g.x1 - g.x0, g.y1 - g.y0, nx, ny); geo.translate((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, 0);
        const P = geo.attributes.position, U = geo.attributes.uv, us = g.uv || 1;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, g.z + (g.dz ? g.dz(x, y) : 0)); U.setXY(i, x * us, y * us); }
        geo.computeVertexNormals(); aoAttr(T, geo, (x, y, z) => g.ao ? g.ao(x, y, z - g.z) : 1);
        const m = new T.Mesh(geo, g.mat); m.name = 'idle:rockFace'; return own(m, { receive: true, merge: true });
      },
      // hanging strands (moss, vines, roots, sea wrack) as crossed cards, one mesh: o { kind, pts:[[x, y, z, length]], w (width), col:[r,g,b],
      // seed }; the strand's top at (x, y, z)
      hang(h) {
        if (!h.pts.length) return null;
        const tex = strandTex(T, h.kind, h.seed || 3), cl = h.col || [1, 1, 1];
        const m = new T.MeshLambertMaterial({ map: tex, color: new T.Color(cl[0], cl[1], cl[2]), alphaTest: 0.4, side: T.DoubleSide });
        const pos = [], nor = [], uv = [], idx = [], R = rng(h.seed || 3);
        for (const [x, y, z, len] of h.pts) {
          const w = (h.w || 0.5) * (0.7 + R() * 0.6), a0 = R() * Math.PI, u0 = R() < 0.5 ? 0 : 1;
          for (let k = 0; k < 2; k++) {
            const a = a0 + k * Math.PI / 2, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, n = pos.length / 3, lean = (R() - 0.5) * 0.12 * len;
            pos.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx + lean, y - len, z + dz, x - dx + lean, y - len, z - dz);
            for (let q = 0; q < 4; q++) nor.push(-Math.sin(a), 0.2, Math.cos(a));
            uv.push(u0, 1, 1 - u0, 1, 1 - u0, 0, u0, 0); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
          }
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
        const me = new T.Mesh(geo, m); me.name = 'idle:hang:' + h.kind; return own(me, { receive: true });
      },
      // points on the boughs of a K.trees group (from its bark, before it is placed): o { n, y0 lowest, seed } -> [[x, y, z]]
      boughs(g, o) {
        let bark = null; g.traverse(m => { if (m.isMesh && m.name === 'DC3D:bark') bark = m; }); if (!bark) return [];
        const P = bark.geometry.attributes.position, N = bark.geometry.attributes.normal, R = rng(o.seed || 5), out = [];
        for (let k = 0; k < o.n * 40 && out.length < o.n; k++) { const i = Math.floor(R() * P.count), y = P.getY(i); if (y < (o.y0 || 1)) continue; if (N && N.getY(i) > 0.2) continue; out.push([P.getX(i), y, P.getZ(i)]); }
        return out;
      },
      // flat litter on the floor (fallen leaves, moss, drifted sand, snow, wet stains, soot): o { kind, n, x0, x1, z0, z1, s:[lo, hi],
      // y(x, z), dens(x, z), col:[r,g,b], seed }; never in the lane's middle (where the figures' own blob shadows go)
      decals(d) {
        const R = rng(d.seed || 9), tex = decalTex(T, d.kind, d.seed || 9), cl = d.col || [1, 1, 1];
        const m = new T.MeshLambertMaterial({ map: tex, color: new T.Color(cl[0], cl[1], cl[2]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        const pos = [], uv = [], nor = [], idx = [];
        for (let k = 0, made = 0; k < d.n * 4 && made < d.n; k++) {
          const x = d.x0 + R() * (d.x1 - d.x0), z = d.z0 + R() * (d.z1 - d.z0); if (d.dens && R() > d.dens(x, z)) continue;
          const s = (d.s ? d.s[0] + R() * (d.s[1] - d.s[0]) : 1) / 2, a = R() * 6.283, q = (R() * 4) | 0, u0 = (q & 1) * 0.5, v0 = (q >> 1) * 0.5, n = pos.length / 3;
          for (const [px, pz, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
            const wx = x + (px * Math.cos(a) - pz * Math.sin(a)) * s, wz = z + (px * Math.sin(a) + pz * Math.cos(a)) * s;
            pos.push(wx, (d.y ? d.y(wx, wz) : 0) + 0.006, wz); uv.push(u0 + u * 0.5, 1 - (v0 + v * 0.5)); nor.push(0, 1, 0);
          }
          idx.push(n, n + 2, n + 1, n, n + 3, n + 2); made++;
        }
        if (!idx.length) return null;
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
        const me = new T.Mesh(geo, m); me.renderOrder = 1; me.name = 'idle:decals:' + d.kind; return own(me, { receive: true });
      },
      // a furnishing of the game's houses (DC3D.scenery.furn), at the figures' scale: o { rot, scale (0.5), y }
      furn(kind, x, z, p) {
        p = p || {}; if (!K.seen(x)) return null;
        const g = S.furn(kind); own(g, { at: [x, p.y || 0, z], rot: p.rot || 0, scale: p.scale || 0.5, cast: p.cast !== false }); g.userData.idleJoin = true;
        if (p.tint) g.traverse(m => { if (m.isMesh && m.material && m.material.color) { m.material = m.material.clone(); m.material.color.multiply(new T.Color(p.tint[0], p.tint[1], p.tint[2])); } });
        return g;
      },
      // a column of the dungeon's fluted shaft in a place's stone, on a plinth, under a capital: o { r (radius, 0.14 x), base, cap, seed, ao }
      column(mat, x, z, h, p) {
        p = p || {}; const r = p.r || 1, bh = p.base === undefined ? 0.22 * r : p.base, ch = p.cap === undefined ? 0.2 * r : p.cap, L = h - bh - ch;
        if (L > 0.05) {
          const geo = S.column(Math.round(L * 20) / 20, p.seed || 1).clone(); geo.scale(r, L / (Math.round(L * 20) / 20), r);
          const U = geo.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 0.9 * r, U.getY(i) * L);
          aoAttr(T, geo, (xx, y) => p.ao ? p.ao(y + bh + L / 2) : ramp((y + L / 2 + bh) / 0.8, 0.55));
          own(new T.Mesh(geo, mat), { at: [x, bh + L / 2, z], cast: true, merge: true });
        }
        const w = 0.2 * r, AO = (xx, y) => p.ao ? p.ao(y) : ramp(y / 0.5, 0.55);
        if (bh > 0) { K.block(mat, x - w * 1.25, 0, z - w * 1.25, x + w * 1.25, bh * 0.55, z + w * 1.25, AO); K.block(mat, x - w * 1.08, bh * 0.55, z - w * 1.08, x + w * 1.08, bh, z + w * 1.08, AO); }
        if (ch > 0 && L > 0.05) { K.block(mat, x - w * 1.1, h - ch, z - w * 1.1, x + w * 1.1, h - ch * 0.45, z + w * 1.1, AO); K.block(mat, x - w * 1.3, h - ch * 0.45, z - w * 1.3, x + w * 1.3, h, z + w * 1.3, AO); }
      },
      // ice: pale and glassy, lit a little from within: o { col, glow, clear (see-through 0..1), seed }
      ice(o) {
        o = o || {}; const tx = iceTex(T, o.seed || 31); tx.repeat.set(o.rep || 1, o.rep || 1);
        const m = new T.MeshPhongMaterial({ map: tx, bumpMap: tx, bumpScale: 0.6, color: new T.Color(o.col || 0xcfe6f6), specular: new T.Color(o.spec || 0x9fc8e8), shininess: o.shine || 80,
          emissive: new T.Color(o.glow || 0x0c2a40), transparent: !!o.clear, opacity: o.clear ? 1 - o.clear : 1, vertexColors: !!o.vc });
        return m;
      },
      // icicles hanging from (x, y, z), length len, root radius r: one merged mesh: list [[x, y, z, len, r]]
      icicles(list, mat) {
        const R = rng(list.length * 13 + 1), geos = [];
        for (let v = 0; v < 4; v++) { const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(new T.Vector2(Math.max(0.0005, (1 - t) ** 1.4 * (1 + 0.18 * Math.sin(t * 19 + v * 2))), -t)); } geos.push(new T.LatheGeometry(pts.reverse(), 7)); }
        for (const [x, y, z, len, r] of list) {
          const g = geos[(R() * 4) | 0].clone(); g.scale(r, len, r); g.rotateY(R() * 6.28);
          own(new T.Mesh(g, mat), { at: [x, y, z], merge: true });
        }
        for (const g of geos) g.dispose();
      },
      // a toothed wheel of the clockwork (extruded with a bevel, spokes cut through): o { r, teeth, th (thickness), spokes, mat } -> Mesh
      // its axle along z, centred on the origin; turn it with rotation.z
      gear(o) {
        const r = o.r, n = o.teeth || Math.max(8, Math.round(r * 40)), r0 = r * (1 - Math.min(0.16, 2.6 / n)), sh = new T.Shape();
        for (let k = 0; k < n; k++) {
          const a = k / n * Math.PI * 2, s = Math.PI * 2 / n;
          for (const [f, rr] of [[0, r0], [0.18, r0], [0.3, r], [0.62, r], [0.74, r0]]) { const b = a + f * s, px = Math.cos(b) * rr, py = Math.sin(b) * rr; if (k === 0 && f === 0) sh.moveTo(px, py); else sh.lineTo(px, py); }
        }
        sh.closePath();
        const ns = o.spokes || 5, ri = r * 0.24, ro = r0 * 0.78, sw = Math.min(0.5, 2.4 / ns);
        for (let k = 0; k < ns; k++) {
          const a0 = k / ns * Math.PI * 2 + sw / 2 * (ro > 0.3 ? 0.6 : 1), a1 = (k + 1) / ns * Math.PI * 2 - sw / 2 * (ro > 0.3 ? 0.6 : 1), hp = new T.Path();
          hp.absarc(0, 0, ro, a0, a1, false); hp.absarc(0, 0, ri + r * 0.06, a1, a0, true); sh.holes.push(hp);
        }
        const hole = new T.Path(); hole.absarc(0, 0, r * 0.06, 0, Math.PI * 2, true); sh.holes.push(hole);
        const th = o.th || r * 0.12, geo = new T.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelThickness: th * 0.18, bevelSize: Math.min(th * 0.18, r * 0.02), bevelSegments: 1, curveSegments: 5 });
        geo.translate(0, 0, -th / 2); const U = geo.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 1.5, U.getY(i) * 1.5);
        const me = new T.Mesh(geo, o.mat); me.castShadow = me.receiveShadow = true;
        const hub = new T.Mesh(new T.CylinderGeometry(r * 0.13, r * 0.13, th * 1.9, 20), o.mat); hub.rotation.x = Math.PI / 2; me.add(hub);
        const rim = new T.Mesh(new T.TorusGeometry((ro + r0) / 2 * 1.0, r * 0.025, 8, Math.max(24, n * 2)), o.mat); me.add(rim);
        return me;
      },
      // rails along x at (z): two iron rails on oak sleepers, o { x0, x1, z, gauge, iron, wood, y(x) }
      rails(o) {
        const g = o.gauge || 0.32, len = o.x1 - o.x0, sh = new T.Shape();
        for (const [a, b] of [[-0.03, 0], [0.03, 0], [0.03, 0.006], [0.008, 0.01], [0.008, 0.03], [0.016, 0.032], [0.016, 0.044], [-0.016, 0.044], [-0.016, 0.032], [-0.008, 0.03], [-0.008, 0.01], [-0.03, 0.006]]) if (!sh.curves.length && a === -0.03 && b === 0) sh.moveTo(a, b); else sh.lineTo(a, b);
        sh.closePath();
        for (const s of [-1, 1]) {
          const geo = new T.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, steps: 1 }); geo.rotateY(Math.PI / 2); geo.translate(o.x0, 0.045, o.z + s * g / 2);
          const U = geo.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 2, U.getY(i) * 2);
          own(new T.Mesh(geo, o.iron), { cast: true, merge: true });
        }
        const R = rng(len * 7 | 0), sl = S.rbox(0.075, 0.045, g + 0.2, 0.01);
        for (let x = o.x0 + 0.1; x < o.x1; x += 0.24 + R() * 0.04) { if (!K.seen(x)) continue; const me = new T.Mesh(sl.clone(), o.wood); me.rotation.y = (R() - 0.5) * 0.12; own(me, { at: [x, 0.022, o.z], cast: true, merge: true }); }
      },
      // the game's smith's anvil (v3Bench 'anvil', RS-862: a waisted body, a flat face, a step, a tapering horn, the hardy hole, on an
      // oak stump bound with iron; a hammer on its face, tongs against the stump), at the figures' scale (0.55): o { rot, iron, wood }
      anvil(x, z, o) {
        const g = new T.Group(), M = (geo, m, px, py, pz) => { const me = new T.Mesh(geo, m); me.position.set(px, py, pz); g.add(me); return me; };
        M(new T.CylinderGeometry(0.17, 0.19, 0.42, 28), o.wood, 0, 0.21, 0);
        for (const y of [0.08, 0.36]) M(new T.TorusGeometry(0.183 - (y > 0.2 ? 0.01 : 0), 0.009, 8, 36), o.iron, 0, y, 0).rotation.x = Math.PI / 2;
        const sh = new T.Shape(); sh.moveTo(-0.17, 0); sh.lineTo(0.15, 0); sh.lineTo(0.15, 0.035); sh.quadraticCurveTo(0.08, 0.05, 0.075, 0.12); sh.lineTo(0.17, 0.15); sh.lineTo(0.2, 0.25); sh.lineTo(0.12, 0.25); sh.lineTo(0.12, 0.27); sh.lineTo(-0.27, 0.27); sh.lineTo(-0.27, 0.2); sh.quadraticCurveTo(-0.16, 0.17, -0.1, 0.12); sh.quadraticCurveTo(-0.11, 0.05, -0.17, 0.035); sh.closePath();
        const eg = new T.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 12 }); eg.translate(0, 0, -0.065);
        M(eg, o.iron, 0, 0.42, 0);
        const horn = M(new T.ConeGeometry(0.058, 0.22, 24), o.iron, 0.31, 0.42 + 0.215, 0); horn.rotation.z = -Math.PI / 2; horn.scale.set(1, 1, 0.85);
        const ha = M(new T.CylinderGeometry(0.012, 0.015, 0.32, 20), o.wood, 0.06, 0.72, 0.08); ha.rotation.set(0, 0.5, Math.PI / 2);
        M(S.rbox(0.05, 0.05, 0.11, 0.01).clone(), o.iron, -0.1, 0.725, 0.0).rotation.y = 0.5;
        for (const sd of [-1, 1]) { const tg = M(S.rbox(0.012, 0.42, 0.012, 0.004).clone(), o.iron, 0.2 + sd * 0.012, 0.22, 0.17); tg.rotation.z = -0.28 + sd * 0.04; }
        own(g, { at: [x, 0, z], rot: o.rot || 0, scale: o.scale || 0.55, cast: true }); g.userData.idleJoin = true; return g;
      },
      // the game's smithy forge (v3Bench 'furnace', RS-862: a stone forge on a footing, a glowing mouth under an arched lintel, a hood
      // narrowing to a round flue, a bed of coals on its hearth, the bellows at its side): o { rot, stone, wood, iron, scale }
      forge(x, z, o) {
        const g = new T.Group(), M = (geo, m, px, py, pz) => { const me = new T.Mesh(geo, m); me.position.set(px, py, pz); g.add(me); return me; };
        const box = (w, h, d, m, px, py, pz) => M(S.rbox(w, h, d, Math.min(0.025, Math.min(w, h, d) * 0.2)).clone(), m, px, py, pz);
        const glowM = new T.MeshStandardMaterial({ color: 0x1a0a04, emissive: new T.Color(0xff6a20), emissiveIntensity: 1.6 });
        box(0.98, 0.14, 0.88, o.stone, 0, 0.07, -0.05); box(0.9, 0.86, 0.8, o.stone, 0, 0.57, -0.05); box(0.96, 0.08, 0.86, o.stone, 0, 1.03, -0.05);
        box(0.4, 0.3, 0.05, glowM, 0, 0.42, 0.33);
        M(new T.TorusGeometry(0.22, 0.045, 10, 28, Math.PI), o.stone, 0, 0.57, 0.36); for (const sd of [-1, 1]) box(0.09, 0.32, 0.1, o.stone, sd * 0.22, 0.42, 0.36);
        M(new T.CylinderGeometry(0.2, 0.42, 0.42, 4, 1), o.stone, 0, 1.28, -0.05).rotation.y = Math.PI / 4; M(new T.CylinderGeometry(0.13, 0.15, 0.9, 24), o.stone, 0, 1.92, -0.05); M(new T.CylinderGeometry(0.17, 0.17, 0.07, 24), o.stone, 0, 2.38, -0.05);
        const coal = new T.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9, emissive: new T.Color(0xff4a10), emissiveIntensity: 0.5, flatShading: true });
        for (let i = 0; i < 9; i++) { const cc = M(new T.DodecahedronGeometry(0.035 + (i % 3) * 0.008, 0), coal, -0.16 + (i % 3) * 0.16 + (i * 0.37 % 0.05), 1.09, -0.12 + Math.floor(i / 3) * 0.09); cc.rotation.set(i, i * 2, i * 3); }
        const bg = new T.Group(); bg.position.set(-0.62, 0.55, 0.05); bg.rotation.set(0, 0, -0.3); g.add(bg);
        const add2 = (geo, m, px, py, pz) => { const me = new T.Mesh(geo, m); me.position.set(px, py, pz); bg.add(me); return me; };
        add2(S.rbox(0.42, 0.025, 0.24, 0.01).clone(), o.wood, 0, 0.06, 0).rotation.z = 0.12; add2(S.rbox(0.42, 0.025, 0.24, 0.01).clone(), o.wood, 0, -0.04, 0);
        add2(S.rbox(0.36, 0.09, 0.22, 0.04).clone(), new T.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.75 }), -0.02, 0.01, 0);
        add2(new T.CylinderGeometry(0.02, 0.03, 0.18, 20), o.iron, 0.28, 0.01, 0).rotation.z = Math.PI / 2; add2(new T.CylinderGeometry(0.015, 0.015, 0.2, 20), o.wood, -0.28, 0.08, 0);
        own(g, { at: [x, 0, z], rot: o.rot || 0, scale: o.scale || 0.55, cast: true }); g.userData.idleJoin = true;
        if (o.light !== false) { const sc = o.scale || 0.55, rr = o.rot || 0; K.light(x + Math.sin(rr) * 0.45 * sc, 0.5 * sc, z + Math.cos(rr) * 0.45 * sc, 0xff6a20, 1.6, 5, 0.25); }
        return g;
      },
      // light through moving water on what lies under it: two drifting layers of caustics, o { y(x, z), x0, x1, z0, z1, col, opacity, rep }
      caustics(o) {
        const tex = causticTex(T, o.seed || 41), rep = o.rep || 0.6;
        for (let l = 0; l < 2; l++) {
          const geo = new T.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate((o.x0 + o.x1) / 2, (o.y || 0.01) + l * 0.002, (o.z0 + o.z1) / 2);
          const U = geo.attributes.uv, P = geo.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, P.getX(i) * rep * (l ? 0.77 : 1), -P.getZ(i) * rep * (l ? 0.77 : 1));
          const t2 = l ? tex.clone() : tex; if (l) t2.needsUpdate = true;
          const m = new T.MeshBasicMaterial({ map: t2, color: o.col || 0x6ad8d0, transparent: true, opacity: o.opacity || 0.35, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
          const me = new T.Mesh(geo, m); me.renderOrder = 1; me.name = 'idle:caustics'; own(me, { receive: false });
          c.anims.push((t) => { t2.offset.set(Math.sin(t * 0.13 + l * 2) * 0.3 + t * 0.011 * (l ? -1 : 1), Math.cos(t * 0.11 + l) * 0.3 + t * 0.007); });
        }
      },
      // water falling from above: o { x, z, w, y0 (top), y1 (where it lands), col, opacity }
      fall(o) {
        const tex = fallTex(T, o.seed || 51), h = o.y0 - (o.y1 || 0);
        const m = new T.MeshBasicMaterial({ map: tex, color: o.col || 0xbfe8f0, transparent: true, opacity: o.opacity || 0.5, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
        for (let i = 0; i < 2; i++) {
          const geo = new T.PlaneGeometry(o.w, h, 1, 1); const U = geo.attributes.uv; for (let k = 0; k < U.count; k++) U.setY(k, U.getY(k) * h / 2.5);
          const me = new T.Mesh(geo, m); me.position.set(o.x, (o.y1 || 0) + h / 2, o.z + i * 0.04); me.rotation.y = i ? 0.5 : -0.3; me.renderOrder = 3; own(me, { receive: false });
        }
        c.anims.push((t) => { tex.offset.y = t * 0.9; });
      },
      // the land boulders' own rock (o3RockTex, its grey the bump) for a big face or a roof, shaded by vertex colours: o { color, bump }
      rockMat(o) {
        o = o || {}; const b = S.boulder(1, 1, { color: o.color || '#8a8a80' }), m = b.material.clone(); b.geometry.dispose();
        m.vertexColors = true; if (o.bump !== undefined) m.bumpScale = o.bump; return m;
      },
      // a soft glow (a light's halo, daylight at a hole in a roof, an ember's breath): o (x, y, z, size, col, opacity, fog) -> Sprite
      glowAt(x, y, z, size, col, opacity, fog) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.3)'), color: col, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: !!fog, opacity: opacity === undefined ? 0.7 : opacity }));
        sp.position.set(x, y, z); sp.scale.setScalar(size); own(sp, { receive: false }); return sp;
      },
      // worked metal, worn: o { col, spec, shine, seed } (a grimy picture under it, so a gear or a rail is not a flat colour)
      metal(o) {
        const N = 128, cv = canvas(N, N), x = cv.getContext('2d'), R = rng(o.seed || 61), im = x.createImageData(N, N), nz = vnoise(o.seed || 61);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = 0.62 + 0.38 * fbm(nz, i / 16, j / 16) - (R() < 0.04 ? 0.15 : 0), q = (j * N + i) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = Math.max(0, Math.min(255, k * 255)); im.data[q + 3] = 255; }
        x.putImageData(im, 0, 0); const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping;
        return new T.MeshStandardMaterial({ map: t, color: new T.Color(o.col), metalness: o.metal === undefined ? 0.75 : o.metal, roughness: o.rough || 0.5 });   // (metal: the rig's own lights and the scene's environment give it its sheen)
      },
      // a hanging chain of iron links from (x, y, z) down len: one merged mesh per material
      chain(x, y, z, len, mat) {
        const L = 0.05, n = Math.floor(len / L), tg = new T.TorusGeometry(0.026, 0.008, 6, 12); tg.scale(1, 1.5, 1);
        for (let i = 0; i < n; i++) { const g = tg.clone(); if (i & 1) g.rotateY(Math.PI / 2); own(new T.Mesh(g, mat), { at: [x, y - i * L, z], merge: true, cast: true }); }
        tg.dispose();
      }
    };
    return K;
  }

  // ---------------------------------------------------------------- the manager's API
  const M = {
    get ready() { return ready; },
    get key() { return cur ? cur.key : null; },
    get building() { return !!cur && !cur.done && !cur.none; },
    background: bg,
    QUALITY,
    setRegion(key) { if (disposed) return; if (cur && cur.key === key) return; start(key); },
    setQuality(q) {
      const nq = QUALITY[q] || QUALITY.medium; if (nq === Q) return; const old = Q; Q = nq;
      if (cur && !cur.none && (old.density !== Q.density || old.shadows !== Q.shadows || old.grass !== Q.grass)) { const k = cur.key; freeCurrent(); start(k); }
    },
    frame(dt, view, R) {
      if (disposed) return;
      camRef = view && view.camera || camRef;
      if (cur && !cur.done) step(R); else if (cur && cur.wait && R) waiting(R);
      T0 += dt; TIME.value = T0; S.tick(T0);
      if (!ready || !cur) return;
      const L = cur.reg.look, D0 = view && view.D0 || 6;
      fog.near = D0 + L.near; fog.far = D0 + L.far;
      if (camRef) { if (cur.sky) { cur.sky.position.copy(camRef.position); cur.sky.updateMatrixWorld(); } if (cur.rings) for (const r of cur.rings) { r.position.set(camRef.position.x, 0, camRef.position.z); r.updateMatrixWorld(); } }
      if (cur.motes && R) cur.motes.uniforms.uH.value = R.domElement.height / (2 * Math.tan(15 * Math.PI / 180));
      for (const p of pool) if (p.used && p.fl) p.L.intensity = p.base * (1 + p.fl * (0.55 * Math.sin(T0 * 11 + p.ph) + 0.3 * Math.sin(T0 * 17.3 + p.ph * 2) + 0.15 * Math.sin(T0 * 29 + p.ph)));
      for (const a of cur.anims) a(T0, dt);
    },
    info() {
      return { key: cur ? cur.key : null, ready, building: M.building, buildMs: cur ? (cur.buildMs || Math.round(cur.ms)) : 0, stepMs: cur ? Math.round(cur.ms) : 0,
        maxStepMs: cur ? Math.round(cur.maxStep || 0) : 0, maxStepAt: cur ? cur.maxAt : 0, stepLog: cur && cur.log ? cur.log.slice() : [], steps: cur ? cur.steps : 0, compileMs: cur ? Math.round(cur.compileMs || 0) : 0, objects: cur ? cur.objects : 0,
        lights: pool.filter(p => p.used).length, quality: Q.name, failed: !!(cur && cur.failed) };
    },
    dispose() {
      if (disposed) return; freeCurrent(); disposed = true;
      for (const p of pool) scene.remove(p.L); pool.length = 0;
      if (scene.fog === fog) scene.fog = null;
    }
  };
  return M;
}

window.DCScenery3D = { REGIONS, QUALITY, LANE, create };
})();
