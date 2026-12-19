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
     .info()                    { key, ready, building, buildMs, objects, lights, quality }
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
   Adding a region = one entry in REGIONS with a build that calls the kit. See the four below.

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
     K.ground(o)                a floor: o { mat, x0, x1, z0, z1, step, height(x,z), ao(x,z) 0..1 } (mat with vc)
     K.wall(o)                  an upright face toward +z: o { mat, x0, x1, z, y0, h, ao(u, y) } (tile-sized texture)
     K.archWall(o)              the same with a pointed arch cut through: o { ..., cx, w, ah, depth, dark }
     K.block(mat, x0,y0,z0, x1,y1,z1, ao)  a block of stone, texture in tiles; ao(x, y) its shading (default: dark at the foot)
     K.prop(kind, x, z, o)      a dungeon furnishing (DC3D.scenery.prop); o { rot, seed, scale, y, blob }
     K.sconce(x, z, o)          a wall torch on a wall facing +z, with its flame and (while one is free) a light
     K.light(x, y, z, col, intensity, distance, flicker)   one of the pooled point lights, or null when none is free
     K.trees(list, o) / K.boulder(r, seed, o) / K.graves(L) / K.bones()   the game's (DC3D.scenery)
     (a group with userData.idleJoin = true has its still parts joined by material when the build ends; K.prop and K.sconce set it)
     K.grass(o)                 the land's grass blades (one region, one tint): o { x0, x1, z0, z1, n, h:[lo,hi], w:[lo,hi], lean,
                                dens(x,z) 0..1, y(x,z) ground height, tint:[r,g,b], sun:[x,y,z], sunCol:[r,g,b] }
     K.water(o)                 still water: o { y, x0, x1, z0, z1, col, theme, part }
     K.mist(o)                  low drifting mist: o { y, x0, x1, z0, z1, col, opacity, layers }
     K.sky(o)                   a dome of sky round the camera: o { top, horizon, moon:[x,y,z] dir, moonCol }
     K.skyline(o)               the game's far tree line or hills: o { kind, col, seed, r, h }
     K.motes(o)                 drifting specks of dust or spores: o { n, x0, x1, z0, z1, y0, y1, col, size }
     K.shaft(o)                 a shaft of light falling from above: o { x, z, w, h, col, opacity, tilt }
     K.wisp(x, y, z, col)       a will-o'-wisp: a glow that bobs over the water, with a light while one is free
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
    // the floor, darker where it meets the wall
    K.ground({ mat: floor, x0: -26, x1: 28, z0: ZW, z1: 24, step: 0.5, ao: (x, z) => ramp((z - ZW) / 0.9, 0.42) * (0.75 + 0.6 * pool(x, TY + (z - ZW) * 0.8)) });
    // the back wall: dressed stone, one stretch in four of the second stone, falling to dark toward the vault; an arch on into the dark
    const AO = (u, y, x) => ramp(y / 0.2, 0.5) * (0.5 * Math.max(0.02, 1 - Math.max(0, y - 0.8) / 4.6) ** 2 + 1.1 * pool(x, y));
    for (let x = -26; x < 28; x += 2) {
      const m = R() < 0.3 ? wall2 : wall;
      if (x === 0) K.archWall({ mat: m, x0: x, x1: x + 2, z: ZW, h: H, cx: x + 1, w: 1.25, ah: 2.15, depth: 1.6, ao: AO, side: trim });
      else K.wall({ mat: m, x0: x, x1: x + 2, z: ZW, h: H, ao: AO });
    }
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
    for (const x of TORCH) K.sconce(x, ZW + 0.005, { y: 0.15, light: x > -2 && x < 3 });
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
    // bones against the wall, a few candles guttering by them
    const B = K.bones();
    for (let i = 0; i < K.n(8); i++) { const x = -8 + R() * 17; if (!K.clear(x, ZW + 0.3, 0.3)) continue; B.heap(x, ZW + 0.32, 0, 40 + i); }
    B.candles(-2.6, ZW + 0.35, 0, 7).candles(9.1, ZW + 0.4, 0, 9);
    K.add(B.build(), { cast: false });
    // dust hanging in the torchlight
    K.motes({ n: K.n(160), x0: -7, x1: 9, z0: -4.4, z1: 1.5, y0: 0.1, y1: 2.6, col: 0xffd8a8, size: 0.035 });
  }
};

/* The Wildwood - root-choked caverns full of teeth: a clearing under a cave's mouth, the rock face behind hung with the roots of the
   wood above, gnarled oaks and firs crowding the sides, mossy boulders in the grass, a shaft of daylight and spores drifting in it */
REGIONS.beast = {
  name: 'The Wildwood',
  look: { fog: 0x0c140c, near: 4, far: 18 },
  build: function* (K) {
    const R = K.rng(23), ZB = -5.2;
    const dirt = K.mat('dgForest', 'floor', { vc: true, tint: [0.7, 0.72, 0.62] }); yield;
    // the floor of the clearing: earth, a little lower and darker toward the rock
    K.ground({ mat: dirt, x0: -26, x1: 28, z0: -14, z1: 24, step: 0.5, height: (x, z) => z < ZB + 0.6 ? (z - (ZB + 0.6)) * 0.2 : 0, ao: (x, z) => ramp((z - ZB) / 1.6, 0.35) });
    yield;
    // the cave's back: a face of boulders heaped up into the dark, moss on their shoulders
    const rockCols = ['#5a5a4e', '#4e4f45', '#64604f', '#575b4a'];
    for (let tier = 0; tier < 7; tier++) {
      for (let x = -15 + tier * 0.7; x < 16; x += 1.1 + R() * 0.9) {
        const r = 0.75 + R() * 0.75 - tier * 0.05, b = K.boulder(r, Math.floor(R() * 1e4), { color: rockCols[(R() * 4) | 0] });
        K.add(b, { at: [x + (R() - 0.5) * 0.5, tier * 1.15 + r * 0.3 - 0.25, ZB - 0.7 - tier * 0.55 - R() * 0.5], rot: R() * 6.28, scale: [1.1, 0.75 + R() * 0.4, 0.8], cast: tier < 2, merge: true });
      }
      yield;
    }
    // the cave's lip overhead (only a tall screen looks that high), the roots coming down out of it
    for (let row = 0; row < 3; row++) for (let x = -13 + row * 0.6; x < 14; x += 1.0 + R() * 0.7) {
      const r = 1 + R() * 0.7;
      K.add(K.boulder(r, Math.floor(R() * 1e4), { color: row ? '#3c3d35' : '#47483f' }), { at: [x, 7.6 + row * 0.5 + R() * 0.4, ZB + 0.6 - row * 1.3 + R() * 0.5], rot: R() * 6.28, scale: [1.2, 0.75, 1.1], merge: true });
    }
    yield;
    // roots hanging over the face from the wood above: the game's own boughs, bare and upside down
    const roots = [];
    for (let i = 0; i < K.n(9); i++) roots.push({ kind: 'oak', x: -12 + i * 3 + R() * 1.5, y: 0, z: 0, scale: 0.9 + R() * 0.5, seed: 300 + i, leaves: false });
    const rg = K.trees(roots, { bark: [0.55, 0.47, 0.4] }); rg.scale.set(0.75, -1.4, 0.75); rg.position.set(0, 8.2, ZB - 0.4); K.add(rg, { cast: false });
    yield;
    // gnarled trees crowding the sides and the back of the clearing
    const trees = [
      { kind: 'oak', x: -6.4, z: -3.3, scale: 1.35, seed: 11 }, { kind: 'oak', x: 7.6, z: -3.6, scale: 1.5, seed: 12 }, { kind: 'pine', x: -9.6, z: -4.2, scale: 1.2, seed: 13 },
      { kind: 'oak', x: 11.5, z: -4.0, scale: 1.3, seed: 14 }, { kind: 'pine', x: 4.6, z: -4.6, scale: 1.05, seed: 15 }, { kind: 'oak', x: -3.5, z: -4.7, scale: 1.1, seed: 16 },
      { kind: 'oak', x: -14, z: -3.2, scale: 1.4, seed: 17 }, { kind: 'pine', x: 15, z: -3.4, scale: 1.3, seed: 18 }, { kind: 'oak', x: -5.2, z: 0.8, scale: 1.2, seed: 19 }
    ].filter((t, i) => i < K.n(9) && K.clear(t.x, t.z, 0.9));
    K.add(K.trees(trees, { tint: [0.78, 0.86, 0.72], bark: [0.8, 0.74, 0.66] }), { cast: true });
    yield;
    // mossy boulders and stones in the grass
    for (let i = 0; i < K.n(16); i++) {
      const x = -12 + R() * 26, z = -4.6 + R() * 6.5, r = 0.18 + R() * 0.5;
      if (!K.clear(x, z, r + 0.2)) continue;
      K.add(K.boulder(r, 50 + i, { color: R() < 0.5 ? '#6f735c' : '#7c7a6a' }), { at: [x, r * 0.25, z], rot: R() * 6.28, scale: [1, 0.7, 1], cast: true, merge: true });
    }
    yield;
    // the grass of the clearing, thicker toward the rock and the trees
    K.grass({ x0: -14, x1: 16, z0: -5.6, z1: 2, n: Math.round(52000 * K.q.grass), h: [0.12, 0.3], tint: [0.9, 1, 0.85], sun: [0.2, 1, -0.6], sunCol: [0.9, 1, 0.7],
      dens: (x, z) => { const out = Math.max(0, Math.min(1, Math.max((-1.8 - z) / 1.6, (LANE.x0 - 0.3 - x) / 1.2, (x - LANE.x1 - 0.3) / 1.2)));
        return 0.3 + out * (0.25 + 0.45 * Math.sin(x * 1.7 + Math.sin(z * 2.3) * 2) ** 2); }, y: (x, z) => z < ZB + 0.6 ? (z - (ZB + 0.6)) * 0.2 : 0 });
    K.shaft({ x: 0.8, z: -3.6, w: 2.6, h: 7, col: 0xe8f0c0, opacity: 0.09, tilt: 0.22 });
    K.motes({ n: K.n(140), x0: -5, x1: 7, z0: -4.5, z1: 1, y0: 0.2, y1: 3.2, col: 0xd8f0b0, size: 0.03 });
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
    K.add(K.trees(dead, { bark: [0.42, 0.4, 0.36], tint: [0.7, 0.66, 0.4], leafK: 0.16 }), { cast: true });
    yield;
    // hummocks of marsh grass along the edge and out in the water
    const hum = K.S.lumpy(2, 0.2, 5, true), humM = K.mat('swamp', 'bush', { tint: [0.6, 0.62, 0.5] });
    for (let i = 0; i < K.n(14); i++) {
      const x = -13 + R() * 27, z = edge(x) - 0.3 - R() * 3.5, r = 0.3 + R() * 0.4;
      if (!K.clear(x, z, r)) continue;
      const m = new K.T.Mesh(hum, humM); K.add(m, { at: [x, WY - r * 0.35, z], scale: [r * 1.4, r * 0.55, r], rot: R() * 6.28, cast: true, merge: true });
    }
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
    // bare trees among the tombs
    const trees = [];
    for (let i = 0; i < K.n(8); i++) { const x = -14 + i * 4 + R() * 2, z = -7.4 - R() * 2; trees.push({ kind: 'oak', x, z, scale: 1.1 + R() * 0.5, seed: 500 + i, leaves: false }); }
    K.add(K.trees(trees, { bark: [0.5, 0.5, 0.54] }), { cast: true });
    yield;
    // skulls and bones by the graves, candles left at the tombs
    const B = K.bones();
    for (let i = 0; i < K.n(10); i++) { const x = -10 + R() * 22, z = -3.2 - R() * 1.2; if (K.clear(x, z, 0.3)) B.heap(x, z, R() * 0.6 - 0.3, 70 + i); }
    for (const [tx, ty] of tombs) if (R() < 0.4) B.candles(tx + 0.5 + OX + 0.3, ty + 0.5 + OZ + 0.62, 0, tx * 13 + ty);
    K.add(B.build(), { cast: false });
    yield;
    // the cold lights: a lantern of ghost-light on either side, mist in the rows
    K.prop('brazier', -5.5, -3.4, { seed: 5, cold: true }); K.prop('brazier', 6.5, -3.8, { seed: 6, cold: true });
    K.grass({ x0: -14, x1: 16, z0: -7.5, z1: 2, n: Math.round(30000 * K.q.grass), h: [0.07, 0.2], tint: [0.75, 0.8, 0.72], sun: [0.42, 0.13, -1], sunCol: [0.6, 0.7, 1],
      dens: (x, z) => (z < -1.9 || x < LANE.x0 || x > LANE.x1 ? 0.35 + 0.65 * Math.sin(x * 1.3 + z * 0.7) ** 2 : 0.25) });
    K.mist({ y: 0.15, x0: -22, x1: 24, z0: -14, z1: -1.4, col: '170,180,220', opacity: 0.5, layers: 2 });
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
      while (performance.now() - t0 < BUDGET) { const t1 = performance.now(), r = cur.it.next(), d = performance.now() - t1; if (d > cur.maxStep) { cur.maxStep = d; cur.maxAt = cur.steps; } cur.steps = (cur.steps || 0) + 1; if (r.done) { cur.done = true; break; } }
    } catch (e) { console.warn('scenery: ' + cur.key + ': ' + (e && e.stack || e)); cur.done = true; cur.failed = true; }
    cur.ms += performance.now() - t0;
    if (cur.done && !cur.failed) { joinStill(cur); finish(R); }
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
  function joinStill(c) {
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
    for (const k in bins) { const L = bins[k]; if (L.length > 1) c.root.add(mergeMeshes(T, L)); }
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
      obj.traverse(m => { if (m.isMesh || m.isInstancedMesh) { m.castShadow = cast && !(m.material && m.material.transparent); m.receiveShadow = recv; } });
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
        const P = geo.attributes.position, U = geo.attributes.uv;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (g.height) P.setY(i, g.height(x, z)); U.setXY(i, x, -z); }
        geo.computeVertexNormals();
        aoAttr(T, geo, (x, y, z) => g.ao ? g.ao(x, z) : 1);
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
        const d = w.depth || 1.5, side = w.side || w.mat, ext0 = new T.ExtrudeGeometry(arch, { depth: d, bevelEnabled: false, curveSegments: 16 });
        const ext = ext0.index ? ext0.toNonIndexed() : ext0, sg = ext.groups.find(q => q.materialIndex === 1) || { start: 0, count: ext.attributes.position.count };
        const EP = ext.attributes.position, EN = ext.attributes.normal, pp = [], nn = [], uu = [];
        for (let i = sg.start; i < sg.start + sg.count; i += 3) for (const k of [0, 2, 1]) {   // (the walls of the extrusion only, wound and lit from inside)
          const j = i + k, x = EP.getX(j), y = EP.getY(j), z = EP.getZ(j), ny = -EN.getY(j);
          pp.push(x + w.cx, y + y0, z + w.z - d); nn.push(-EN.getX(j), ny, -EN.getZ(j)); uu.push(Math.abs(ny) > 0.5 ? x : z, Math.abs(ny) > 0.5 ? z : y);
        }
        if (ext !== ext0) ext0.dispose(); ext.dispose();
        const ix = new T.BufferGeometry(); ix.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); ix.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); ix.setAttribute('uv', new T.Float32BufferAttribute(uu, 2));
        aoAttr(T, ix, (x, y, z) => 0.06 + 0.75 * Math.pow(Math.max(0, Math.min(1, (z - (w.z - d)) / d)), 1.6));
        own(new T.Mesh(ix, side), { receive: true, merge: true });
        const back = new T.Mesh(new T.PlaneGeometry(w.w + 0.2, w.ah + 0.2), new T.MeshBasicMaterial({ color: 0x000000 })); back.position.set(w.cx, y0 + w.ah / 2, w.z - d + 0.01); own(back, { receive: false });
        // a frame of trim round the arch
        const ring = S.arch(w.w + 0.3, w.ah + 0.18); ring.holes.push(new T.Path(S.arch(w.w, w.ah).getPoints(16).map(p => new T.Vector2(p.x, p.y + 0.0001)).reverse()));
        const rg = new T.ExtrudeGeometry(ring, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 16 });
        { const P3 = rg.attributes.position, U3 = rg.attributes.uv; for (let i = 0; i < U3.count; i++) U3.setXY(i, P3.getX(i) * 1.5, P3.getY(i) * 1.5); }
        rg.translate(w.cx, y0, w.z); aoAttr(T, rg, (x, y) => ramp(y / 0.25, 0.55));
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
        const fl = g.userData.flame; fl.userData.idleMoves = true; const ph = x * 3.1, lp = g.userData.light.clone(); g.updateMatrixWorld(true); lp.applyMatrix4(g.matrixWorld);
        c.anims.push((t) => { fl.scale.set(0.85 * (0.9 + 0.12 * Math.sin(t * 13 + ph)), 0.85 * (0.85 + 0.25 * Math.sin(t * 9.7 + ph * 2) + 0.08 * Math.sin(t * 23 + ph)), 0.85 * (0.9 + 0.12 * Math.cos(t * 11 + ph))); fl.rotation.y = t * 2; fl.updateMatrixWorld(true); });
        // its glow on the wall round it
        const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,200,130,0.9)', 'rgba(255,140,50,0.25)'), blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
        glow.position.copy(lp); glow.scale.setScalar(1.1); root.add(glow);
        c.anims.push((t) => { glow.material.opacity = 0.45 + 0.1 * Math.sin(t * 15 + ph); });
        if (p.light !== false) K.light(lp.x, lp.y, lp.z + 0.35, 0xff9a48, 2.4, 6.5, 0.22);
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
        const nm = S.material('swamp', 'water').normalMap, cl = w.col || [0.06, 0.08, 0.07];
        const n2 = nm.clone(); n2.needsUpdate = true; n2.wrapS = n2.wrapT = T.RepeatWrapping;
        const m = new T.MeshPhongMaterial({ color: new T.Color(cl[0], cl[1], cl[2]), specular: new T.Color(0.55, 0.6, 0.55), shininess: 90, normalMap: n2, normalScale: new T.Vector2(0.35, 0.35) });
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
        const me = new T.Mesh(new T.SphereGeometry(60, 32, 16), m); me.renderOrder = -10; me.frustumCulled = false; me.name = 'idle:sky';
        c.sky = me; own(me, { receive: false });
      },
      skyline(s) {
        const tex = S.horizon(s.kind || 'trees', s.seed || 7), r = s.r || 44, h = s.h || 7;
        const geo = new T.CylinderGeometry(r, r, h, 96, 1, true); geo.translate(0, h / 2 - 0.4, 0);
        tex.repeat.x = 2; tex.anisotropy = 8;
        const m = new T.MeshBasicMaterial({ map: tex, color: new T.Color(s.col || 0x202820).convertSRGBToLinear(), transparent: true, side: T.BackSide, fog: false, depthWrite: false, toneMapped: false });
        const me = new T.Mesh(geo, m); me.renderOrder = -9; me.frustumCulled = false; me.name = 'idle:skyline'; c.ring = me; own(me, { receive: false });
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
      anim(fn) { c.anims.push(fn); }   // (fn moves things? call their updateMatrixWorld(true): the diorama's matrices are frozen once shown)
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
      if (camRef) { if (cur.sky) { cur.sky.position.copy(camRef.position); cur.sky.updateMatrixWorld(); } if (cur.ring) { cur.ring.position.set(camRef.position.x, 0, camRef.position.z); cur.ring.updateMatrixWorld(); } }
      if (cur.motes && R) cur.motes.uniforms.uH.value = R.domElement.height / (2 * Math.tan(15 * Math.PI / 180));
      for (const p of pool) if (p.used && p.fl) p.L.intensity = p.base * (1 + p.fl * (0.55 * Math.sin(T0 * 11 + p.ph) + 0.3 * Math.sin(T0 * 17.3 + p.ph * 2) + 0.15 * Math.sin(T0 * 29 + p.ph)));
      for (const a of cur.anims) a(T0, dt);
    },
    info() {
      return { key: cur ? cur.key : null, ready, building: M.building, buildMs: cur ? (cur.buildMs || Math.round(cur.ms)) : 0, stepMs: cur ? Math.round(cur.ms) : 0,
        maxStepMs: cur ? Math.round(cur.maxStep || 0) : 0, maxStepAt: cur ? cur.maxAt : 0, steps: cur ? cur.steps : 0, compileMs: cur ? Math.round(cur.compileMs || 0) : 0, objects: cur ? cur.objects : 0,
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
