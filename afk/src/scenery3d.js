/* ==========================================================================
   Copied into Depthcrawl AFK from Depthcrawl Idle's idle/scenery3d.js (branch claude/jolly-euler-pyeobq, same author) and used as is,
   but for AFK's additions, all marked "(Depthcrawl AFK)":
   - kit(c): a region may carry tint [r,g,b] (multiplied into every material, ground and bark) and leaf [r,g,b] (trees, grass);
   - the trades' work places, before the hazards: afkSmithy, afkCamp, afkGrove (woodcutting), afkHerbs (herbalism), afkHunt
     (skinning; scene3d lays the quarry down), afkWoodshop, afkTannery, afkLoom (tailoring), afkStill (alchemy), afkShrine
     (enchanting), afkJeweller; mining uses construct, fishing swamp;
   - eight zone places afk_<zone> (AFK_ZONES): a base region's build in the zone's own tint, leaf and air, its base's weather.
   AFK's 18 zones map to regions in scene3d.js (ZONE_REGION): the ten base regions once each, the other eight to afk_<zone>.
   ==========================================================================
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
     .setHazard(level)          the region's standing hazard made visible (HAZARDS below: Miasma's green fog, the Sands' heat shimmer and
                                blown sand, the Frostdeep's blizzard, ...): 0 hides it, 1 (the default) is its own look, more (a later
                                cycle) is denser and stronger, up to about 1.75. Cheap to call every frame (a uniform and a flag)
     .hazard                    the level set
     .setCalm(on)               reduced motion: the hazard's moving parts stand still (its clock stops; they stay where they are).
                                Defaults to the system's prefers-reduced-motion
     .calm                      the flag set
     .info()                    { key, ready, building, buildMs, maxStepMs, stepLog (ms of each build step), objects, lights, quality,
                                  hazard: { level, calm, shown, parts } }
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
     K.drift / K.haze / K.shimmer / K.hzGlow / K.hzLight / K.hzPulse / K.hzAnim   the hazard's weather (see HAZARDS): particles, sheets of
                                haze, heat shimmer, a pulsing glow, a pooled light it drives; K.fires() where torches burn, K.ref what a
                                build hands its hazard (the Keep's banner cloth)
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
const FIRST = 40;         // (Depthcrawl AFK) the page's first place: nothing is seen moving yet, so it is made in longer goes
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

// ------------------------------------------------------------------ surfaces: photographic rock, earth, timber, metal and carved stone
/* The game's own stone is a 64-pixel pattern, made for a dungeon seen in a small window: at full screen its dots and squiggles show.
   A surface here is made at load instead, once a page: a height field and its colour, a normal map worked out from the height, and an
   ORM map (R the occlusion in its hollows, G roughness, B metalness; one picture for the three maps), and for carved runes a glow
   map; every one tiles. It is made in slices (a generator: rows until SLICE ms have gone, then `yield`), kept as bytes in SURF, and
   handed to each diorama as textures of its own (freed with it; the bytes stay for the next visit). K.surface(name, o) makes the
   material; RECIPES below say what each surface is. */
const SURF = {};
const SLICE = 16;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - Math.floor(x);
// tiling gradient noise: n(x, y, px, py) about -0.7 .. 0.7, repeating every px cells in x and py in y (integers, at most 256)
function gnoise(seed) {
  const R = rng(seed), perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; const a = R() * 6.2832; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  return (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const h00 = perm[perm[x0] + y0], h10 = perm[perm[x1] + y0], h01 = perm[perm[x0] + y1], h11 = perm[perm[x1] + y1];
    const n00 = gx[h00] * fx + gy[h00] * fy, n10 = gx[h10] * (fx - 1) + gy[h10] * fy, n01 = gx[h01] * fx + gy[h01] * (fy - 1), n11 = gx[h11] * (fx - 1) + gy[h11] * (fy - 1);
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return (n00 + (n10 - n00) * u) + ((n01 + (n11 - n01) * u) - (n00 + (n10 - n00) * u)) * v;
  };
}
// fractal sum of it over a tile: u, v 0..1, P cells across at the first octave (Q down, default P): about -1 .. 1
function fbmT(n, u, v, P, oct, Q) {
  Q = Q || P; let s = 0, a = 1, f = 1, w = 0;
  for (let k = 0; k < oct; k++) { s += a * n(u * P * f, v * Q * f, P * f, Q * f); w += a; a *= 0.5; f *= 2; }
  return s / w * 1.6;
}
// tiling cells (Voronoi): G x G jittered sites over the tile -> { f1, f2 (distances to the nearest two, in cells), id, dx, dy (from
// the nearest site, in cells), r (that cell's own 0..1) }; one result object, reused
function voro(seed, G, jit) {
  const R = rng(seed), sx = new Float32Array(G * G), sy = new Float32Array(G * G), rid = new Float32Array(G * G), out = { f1: 0, f2: 0, id: 0, dx: 0, dy: 0, r: 0 };
  for (let k = 0; k < G * G; k++) { sx[k] = 0.5 + (R() - 0.5) * jit; sy[k] = 0.5 + (R() - 0.5) * jit; rid[k] = R(); }
  return (u, v) => {
    const x = u * G, y = v * G, xi = Math.floor(x), yi = Math.floor(y); let f1 = 1e9, f2 = 1e9, id = 0, ddx = 0, ddy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, k = (((cy % G) + G) % G) * G + (((cx % G) + G) % G), dx = x - cx - sx[k], dy = y - cy - sy[k], d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; id = k; ddx = dx; ddy = dy; } else if (d < f2) f2 = d;
    }
    out.f1 = Math.sqrt(f1); out.f2 = Math.sqrt(f2); out.id = id; out.dx = ddx; out.dy = ddy; out.r = rid[id]; return out;
  };
}
// courses of dressed blocks over a tile W x Hh (units): rows [heights], block lengths lmin..lmax, the last of a row wrapping round
function ashlar(seed, W, rows, lmin, lmax) {
  const R = rng(seed), L = []; let y = 0;
  for (const rh of rows) { const x0 = R() * lmax, cuts = [x0]; let x = x0; for (;;) { const l = lmin + R() * (lmax - lmin); if (x + l > x0 + W - lmin * 0.8) break; x += l; cuts.push(x); } cuts.push(x0 + W); L.push({ y0: y, y1: y + rh, cuts }); y += rh; }
  const out = { id: 0, ex: 0, ey: 0, lx: 0, ly: 0, bw: 1, bh: 1 }, Ht = y;
  return (x, yy) => {
    yy = ((yy % Ht) + Ht) % Ht; let r = 0; while (r < L.length - 1 && yy >= L[r].y1) r++;
    const row = L[r], c = row.cuts; let xs = ((x % W) + W) % W; if (xs < c[0]) xs += W; let k = 0; while (k < c.length - 2 && xs >= c[k + 1]) k++;
    out.id = r * 32 + k; out.lx = xs - c[k]; out.bw = c[k + 1] - c[k]; out.ly = yy - row.y0; out.bh = row.y1 - row.y0;
    out.ex = Math.min(out.lx, out.bw - out.lx); out.ey = Math.min(out.ly, out.bh - out.ly); return out;
  };
}
const hash1 = (i) => { let h = Math.imul(i ^ 0x5bd1e995, 0x2c1b3c6d); h ^= h >>> 15; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
// a rune: a stave and its twigs, as the old carvers cut them (lines only: a chisel cuts straight), in a box s high at (cx, cy)
function drawRune(x, cx, cy, s, R) {
  const w = s * 0.42, t = cy - s / 2, b = cy + s / 2, kind = (R() * 9) | 0; x.beginPath();
  const L = (a, b2, c, d) => { x.moveTo(cx + a * w, cy + b2 * s / 2); x.lineTo(cx + c * w, cy + d * s / 2); };
  if (kind === 7) { L(-1, -1, -1, 1); L(1, -1, 1, 1); L(-1, -1, 1, 1); L(1, -1, -1, 1); }                       // dagaz
  else if (kind === 8) { L(-0.6, -1, 0.6, -0.2); L(0.6, -0.2, -0.6, 0.4); L(-0.6, 0.4, 0.6, 1); }                  // sowilo
  else {
    x.moveTo(cx, t); x.lineTo(cx, b);
    const tw = [[0, -1, 1, -0.4], [0, -1, -1, -0.4], [0, -0.3, 1, 0.3], [0, -0.3, -1, 0.3], [0, -1, 1, -0.55, 0, -0.1], [-1, -0.6, 1, 0.1], [0, 0.2, 1, 0.9], [0, -0.6, 0.9, -0.95]];
    const n = 1 + ((R() * 2.4) | 0), used = new Set();
    for (let k = 0; k < n; k++) { const i = (R() * tw.length) | 0; if (used.has(i)) continue; used.add(i); const q = tw[i]; L(q[0], q[1], q[2], q[3]); if (q.length > 4) { x.moveTo(cx + q[2] * w, cy + q[3] * s / 2); x.lineTo(cx + q[4] * w, cy + q[5] * s / 2); } }
    if (R() < 0.3) { x.moveTo(cx + w * 0.55 + s * 0.08, cy + s * 0.2); x.arc(cx + w * 0.55, cy + s * 0.2, s * 0.08, 0, 6.2832); }
  }
  x.stroke();
}
// the cult's sigil: rings, a seven-pointed star cut across them, an eye at the heart, runes round the band
function drawSigil(x, cx, cy, r, R, runes) {
  x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.stroke(); x.beginPath(); x.arc(cx, cy, r * 0.93, 0, 6.2832); x.stroke();
  x.beginPath(); x.arc(cx, cy, r * 0.66, 0, 6.2832); x.stroke();
  x.beginPath(); for (let i = 0; i <= 7; i++) { const a = i * 3 / 7 * 6.2832 - Math.PI / 2; x.lineTo(cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66); } x.stroke();
  x.beginPath(); x.moveTo(cx - r * 0.24, cy); x.quadraticCurveTo(cx, cy - r * 0.2, cx + r * 0.24, cy); x.quadraticCurveTo(cx, cy + r * 0.2, cx - r * 0.24, cy); x.stroke();
  x.beginPath(); x.arc(cx, cy, r * 0.065, 0, 6.2832); x.stroke();
  for (let i = 0; i < runes; i++) { const a = i / runes * 6.2832; x.save(); x.translate(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); x.rotate(a + Math.PI / 2); drawRune(x, 0, 0, r * 0.17, R); x.restore(); }
}
// strokes drawn on a canvas -> a 0..1 mask, row 0 at the picture's foot (a texture's v = 0), optionally blurred (px)
function strokeMask(W, H, draw, lw, blur) {
  const c = canvas(W, H), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round';
  draw(x); let src = c;
  if (blur) { const c2 = canvas(W, H), x2 = c2.getContext('2d'); x2.filter = 'blur(' + blur + 'px)'; x2.drawImage(c, 0, 0); src = c2; }
  const d = src.getContext('2d').getImageData(0, 0, W, H).data, m = new Float32Array(W * H);
  for (let j = 0; j < H; j++) { const r = (H - 1 - j) * W; for (let i = 0; i < W; i++) m[j * W + i] = d[(r + i) * 4] / 255; }
  return m;
}
// dressed stone: a block's face (no joints), tooled and weathered: -> o.h (px), o.r/g/b, o.ro; col the stone's [r, g, b]
function stoneFace(N, u, v, o, col, P, lx, ly, ang, rr) {
  const lo = fbmT(N[0], u, v, P, 3), fine = fbmT(N[1], u, v, P * 8, 4), pit = fbmT(N[2], u, v, P * 24, 2);
  const tool = Math.sin((lx * Math.cos(ang) + ly * Math.sin(ang)) * 140 + fine * 2.5) * 0.5 + 0.5;
  const streak = sm(0.1, 0.7, fbmT(N[3], u, v, P * 6, 3, Math.max(1, Math.round(P / 2))));
  const k = (0.86 + 0.22 * (rr - 0.5)) * (0.9 + 0.12 * lo) * (0.94 + 0.1 * fine) * (1 - 0.22 * streak) * (pit < -0.55 ? 0.7 : 1);
  o.r = col[0] * k * (1 + (rr - 0.5) * 0.08); o.g = col[1] * k; o.b = col[2] * k * (1 - (rr - 0.5) * 0.08);
  o.h = lo * 4 + fine * 1.8 + tool * 0.12 - (pit < -0.55 ? 1.5 : 0); o.ro = 0.84 - 0.28 * streak + 0.06 * fine; o.ao = pit < -0.55 ? 0.7 : 1;
}
const RECIPES = {
  // the mine's hard rock: broken into chunks along its joints, hewn faces, grainy grey-brown, rust-stained, quartz veins with gold in them
  mineRock: { w: 1024, h: 1024, *make() {
    const n1 = gnoise(301), n2 = gnoise(302), n3 = gnoise(303), n4 = gnoise(304), n5 = gnoise(305), n6 = gnoise(306), n7 = gnoise(311), n8 = gnoise(312);
    const V1 = voro(307, 5, 0.85), V2 = voro(308, 13, 0.9), V3 = voro(309, 150, 1), c1 = 1024 / 5, c2 = 1024 / 13;
    const R = rng(310), GX = [], GY = []; for (let i = 0; i < 400; i++) { const a = R() * 6.28, s = 0.1 + R() * 0.35; GX.push(Math.cos(a) * s); GY.push(Math.sin(a) * s); }
    return (u, v, o) => {
      const wu = u + 0.02 * fbmT(n1, u, v, 4, 3), wv = v + 0.02 * fbmT(n1, u + 0.37, v + 0.71, 4, 3);
      const a = V1(wu, wv), ea = (a.f2 - a.f1) * c1, fa = ((a.r - 0.5) * 20 + (GX[a.id] * a.dx + GY[a.id] * a.dy) * c1) * sm(0, 16, ea);
      const b = V2(wu, wv), eb = (b.f2 - b.f1) * c2, fb = ((GX[b.id + 30] * b.dx + GY[b.id + 30] * b.dy) * c2 * 0.6) * sm(0, 7, eb);
      // (the joints open as cracks only here and there, so the chunks run together and the cracks wander, not a net of cells)
      const crA = (1 - sm(0.5, 4, ea)) * sm(0.15, 0.45, fbmT(n7, u, v, 5, 3)), crB = (1 - sm(0.3, 1.8, eb)) * sm(0.5, 0.8, fbmT(n8, u, v, 7, 3)) * 0.2;
      const frc = (1 - sm(0.6, 2.4, Math.abs(fbmT(n4, wu + 0.21, wv + 0.4, 3, 4)) * 320)) * sm(-0.1, 0.3, fbmT(n3, u + 0.6, v, 3, 2));
      const fine = fbmT(n2, u, v, 16, 5), g = V3(u, v).r, rid = 1 - Math.abs(fbmT(n8, u + 0.3, v, 24, 3));
      // (each chunk's faces lit from above in the colour too: the lamps sit low and in front, and would flatten the hewing)
      const lit = (1 - 0.4 * GY[a.id] * sm(0, 16, ea) - 0.12 * GX[a.id]) * (1 - 0.12 * GY[b.id + 30] * sm(0, 7, eb));
      const lo = fbmT(n3, u, v, 3, 4) * 0.5 + 0.5, tone = lit * (0.9 + (a.r - 0.5) * 0.16 + (b.r - 0.5) * 0.08) * (0.9 + (g - 0.5) * 0.2) * (0.94 + fine * 0.08) * (0.92 + rid * 0.1);
      let r = mix(0.34, 0.46, lo) * tone, gg = mix(0.31, 0.39, lo) * tone, bb = mix(0.28, 0.32, lo) * tone;
      const st = sm(0.05, 0.55, fbmT(n4, u, v, 5, 4)) * 0.75; r = mix(r, 0.46 * tone, st); gg = mix(gg, 0.27 * tone, st); bb = mix(bb, 0.14 * tone, st);
      // veins: where a warped field crosses zero, fading in and out along their run
      const vf = fbmT(n5, wu, wv, 2, 3), vw = 2.5 + 4 * (fbmT(n6, u, v, 4, 2) * 0.5 + 0.5), on = sm(0.0, 0.35, fbmT(n6, u + 0.5, v + 0.2, 2, 2)), dv = Math.abs(vf) * 300;
      const vein = (1 - sm(vw * 0.35, vw, dv)) * on, halo = (1 - sm(vw, vw * 4, dv)) * on * 0.5;
      r = mix(r, 0.5 * tone, halo); gg = mix(gg, 0.34 * tone, halo); bb = mix(bb, 0.2 * tone, halo);
      let ro = 0.9 - 0.06 * fine, me = 0;
      if (vein > 0) { const q = mix(0.64, 0.54, g) * (0.9 + fine * 0.1); r = mix(r, q * 1.0, vein); gg = mix(gg, q * 0.95, vein); bb = mix(bb, q * 0.85, vein); ro = mix(ro, 0.45, vein);
        if (g > 0.8 && vein > 0.4) { r = 0.86; gg = 0.64; bb = 0.3; me = 1; ro = 0.32; } }
      else if (g > 0.985 && on > 0.5 && Math.abs(vf) < 0.05) { r = 0.8; gg = 0.6; bb = 0.3; me = 1; ro = 0.3; }
      const cav = 1 - 0.5 * crA - 0.3 * crB - 0.55 * frc;
      o.r = r * cav; o.g = gg * cav; o.b = bb * cav; o.ro = ro; o.me = me; o.ao = 1 - 0.6 * crA - 0.35 * crB - 0.6 * frc;
      o.h = fa + fb + fine * 5 + rid * 3 - crA * 12 - crB * 4 - frc * 10 + vein * 2;
    };
  } },
  // the stope's floor: earth packed hard by boots and wheels, stones and gravel trodden into it, coal grit, damp patches
  mineFloor: { w: 1024, h: 1024, *make() {
    const n1 = gnoise(321), n2 = gnoise(322), n3 = gnoise(323), G1 = voro(324, 22, 0.9), G2 = voro(325, 60, 0.9), G3 = voro(326, 170, 1), c1 = 1024 / 22, c2 = 1024 / 60;
    return (u, v, o) => {
      const dirt = fbmT(n1, u, v, 6, 5), damp = sm(0.05, 0.5, fbmT(n2, u, v, 3, 3)), fine = fbmT(n3, u, v, 48, 3);
      let h = dirt * 6 + fine * 1.5, k = (0.88 + dirt * 0.14) * (0.94 + fine * 0.1) * (1 - 0.3 * damp);
      let r = 0.38 * k, g = 0.31 * k, b = 0.24 * k, ro = 0.95 - 0.3 * damp, ao = 1;
      const st = (V, cs, dens, hk, base) => {
        if (V.r > dens) return false; const rad = 0.2 + 0.26 * frac(V.r * 37.1), d = V.f1 / rad * (1 + 0.35 * fine + 0.2 * Math.sin(Math.atan2(V.dy, V.dx) * 3 + V.r * 40));
        if (d < 1.35 && d >= 1) ao *= 0.55 + 0.45 * sm(1, 1.35, d);
        if (d >= 1) return false; const dome = Math.sqrt(1 - d * d), t = frac(V.r * 91.7);
        h = Math.max(h, dirt * 6 + dome * rad * cs * hk); const kk = base * (0.72 + 0.4 * t) * (0.8 + 0.2 * dome) * (0.92 + fine * 0.14) * (1 - 0.25 * damp);
        r = kk * (t > 0.7 ? 1.04 : 0.98); g = kk * 0.95; b = kk * (t < 0.3 ? 0.84 : 0.9); ro = 0.7 - 0.2 * damp; ao *= 0.75 + 0.25 * sm(0.75, 0.2, d); return true;
      };
      if (!st(G1(u, v), c1, 0.3, 0.3, 0.34)) st(G2(u, v), c2, 0.38, 0.35, 0.32);
      const q = G3(u, v); if (q.r < 0.14 && q.f1 < 0.32) { r = g = b = 0.05; ro = 0.5; h -= 0.5; }
      o.r = r; o.g = g; o.b = b; o.ro = ro; o.ao = ao; o.h = h;
    };
  } },
  // a sawn timber's face: the grain running along v, rings and late wood, fibres, checks split along the grain, a knot or two, weathered grey
  wood: { w: 512, h: 1024, *make() {
    const n1 = gnoise(331), n2 = gnoise(332), n3 = gnoise(333), n4 = gnoise(334), R = rng(335), KN = [];
    for (let i = 0; i < 3; i++) KN.push([R(), R(), 9 + R() * 12]);
    return (u, v, o) => {
      let def = 0, kc = 0;
      for (const [ku, kv, kr] of KN) { let du = u - ku, dv = v - kv; du -= Math.round(du); dv -= Math.round(dv); const px = du * 512, py = dv * 1024, d2 = (px * px) / (kr * kr) + (py * py) / (kr * kr * 6.25), e = Math.exp(-d2 * 0.25);
        def += e * Math.sign(px) * 1.6; kc = Math.max(kc, 1 - sm(0.5, 1.2, Math.sqrt(d2))); }
      const t = u * 11 + fbmT(n1, u, v, 2, 3, 3) * 0.9 + def, ring = frac(t), late = sm(0.62, 0.9, ring) * (1 - sm(0.93, 1, ring));
      const fib = fbmT(n2, u, v, 64, 3, 3), weather = sm(-0.3, 0.5, fbmT(n4, u, v, 3, 3, 5));
      const ck = (1 - sm(0.004, 0.02, Math.abs(fbmT(n3, u, v, 5, 2, 2)))) * sm(0.15, 0.4, fbmT(n4, u + 0.5, v, 2, 2, 2));
      const k = (0.86 + 0.14 * fib) * (1 - 0.32 * late) * (1 - 0.55 * kc) * (1 - 0.75 * ck);
      o.r = mix(0.5, 0.44, weather) * k; o.g = mix(0.36, 0.4, weather) * k; o.b = mix(0.22, 0.34, weather) * k;
      o.h = -late * 2.2 + fib * 1.6 - ck * 8 - kc * 1.5 + weather * fib * 1.2; o.ro = 0.78 + 0.14 * weather; o.ao = 1 - 0.6 * ck;
    };
  } },
  // (Depthcrawl AFK) a house's surfaces: floor boards worn along the middle (8 to the tile's width, their ends staggered), lime plaster laid by
  // trowel, a wall of field stones in lime mortar, a floor of worn flags, a plain weave, tanned leather
  houseBoards: { w: 1024, h: 1024, *make() {
    const n1 = gnoise(701), n2 = gnoise(702), n3 = gnoise(703), n4 = gnoise(704), NB = 8;
    return (u, v, o) => {
      const b = Math.floor(u * NB), x = u * NB - b, off = hash1(b + 7), L = v * 2 + off * 2, e = Math.floor(L) % 2, y = L - Math.floor(L), id = b * 2 + e, r1 = hash1(id + 40), r2 = hash1(id + 90);
      const ex = Math.min(x, 1 - x) * 128, ey = Math.min(y, 1 - y) * 512, gap = Math.min(sm(0.8, 3.2, ex), sm(0.8, 2.6, ey));
      const t = x * (2.2 + r1 * 2) + r2 * 9 + fbmT(n1, u, v, 4, 3, 2) * (0.8 + r1), ring = frac(t), late = sm(0.5, 0.9, ring) * (1 - sm(0.92, 1, ring));
      const fib = fbmT(n2, u, v, 96, 3, 4), wear = sm(-0.3, 0.55, fbmT(n3, u, v, 3, 3)), dirt = sm(0.15, 0.7, fbmT(n4, u, v, 5, 4));
      const nail = Math.min(Math.hypot((x - 0.2) * 128, ey - 12), Math.hypot((x - 0.8) * 128, ey - 12)), nl = 1 - sm(2.2, 3.4, nail), edge = sm(0, 14, ex);
      const k = (0.78 + 0.34 * r1) * (1 - 0.24 * late) * (0.92 + 0.12 * fib) * (0.82 + 0.18 * edge) * (1 - 0.22 * dirt) * (0.94 + 0.12 * wear) * (1 - 0.6 * nl);
      o.r = 0.47 * k * (0.12 + 0.88 * gap); o.g = (0.325 + 0.02 * r2) * k * (0.1 + 0.9 * gap); o.b = (0.2 + 0.03 * wear) * k * (0.09 + 0.91 * gap);
      o.h = -(1 - gap) * 9 - late * 1.1 + fib * 1.0 + (r1 - 0.5) * 2 - Math.pow(1 - sm(0, 9, ex), 2) * 2.4 + nl * 1.5; o.ro = 0.72 - 0.2 * wear + 0.12 * dirt; o.ao = 0.35 + 0.65 * gap;
    };
  } },
  housePlaster: { w: 512, h: 512, *make() {
    const n1 = gnoise(711), n2 = gnoise(712), n3 = gnoise(713), n4 = gnoise(714);
    return (u, v, o) => {
      const lo = fbmT(n1, u, v, 3, 4), tr = fbmT(n2, u, v, 5, 3, 14), fine = fbmT(n3, u, v, 64, 2), ck = (1 - sm(0.003, 0.014, Math.abs(fbmT(n4, u, v, 3, 3)))) * sm(0.2, 0.5, fbmT(n1, u + 0.4, v, 2, 2));
      const st = sm(0.1, 0.75, fbmT(n4, u, v + 0.3, 2, 4)), k = (0.93 + 0.08 * lo + 0.04 * tr + 0.03 * fine) * (1 - 0.35 * ck);
      o.r = mix(0.80, 0.68, st) * k; o.g = mix(0.735, 0.60, st) * k; o.b = mix(0.625, 0.465, st) * k; o.h = lo * 5 + tr * 3 + fine * 0.7 - ck * 3; o.ro = 0.93; o.ao = 1 - 0.3 * ck;
    };
  } },
  houseStone: { w: 1024, h: 1024, *make() {
    const n1 = gnoise(721), n2 = gnoise(722), n3 = gnoise(723), n4 = gnoise(724), V1 = voro(725, 9, 0.8);
    return (u, v, o) => {
      const wx = fbmT(n1, u, v, 9, 2) * 0.016, wy = fbmT(n2, u, v, 9, 2) * 0.016, q = V1(frac(u + wx), frac(v + wy)), r = q.r, id = q.id, e = q.f2 - q.f1, r2 = hash1(id + 5), r3 = hash1(id + 77);
      const m = sm(0.03, 0.1, e + fbmT(n3, u, v, 40, 2) * 0.025), fc = fbmT(n3, u, v, 24, 4), lo = fbmT(n4, u, v, 10, 3), dome = sm(0.04, 0.5, e);
      const k = (0.52 + 0.55 * r) * (0.88 + 0.26 * fc + 0.12 * lo) * (0.8 + 0.2 * dome), warm = r2 * 0.1 - 0.04;
      const mr = 0.40 + 0.07 * fc, mg = 0.36 + 0.06 * fc, mb = 0.30 + 0.05 * fc;
      o.r = mix(mr, (0.545 + warm) * k, m); o.g = mix(mg, (0.50 + warm * 0.4) * k, m); o.b = mix(mb, (0.445 - warm * 0.3 + r3 * 0.03) * k, m);
      o.h = m * (6 + dome * 11) + fc * 2.6 * m + (1 - m) * fc * 1.6 + ((q.dx * (r2 - 0.5) + q.dy * (r3 - 0.5)) * 9) * m; o.ro = 0.9; o.ao = 0.6 + 0.4 * Math.max(m, 0.2);
    };
  } },
  houseFlags: { w: 1024, h: 1024, *make() {
    const A = ashlar(731, 1, [0.27, 0.21, 0.29, 0.23], 0.22, 0.42), n1 = gnoise(732), n2 = gnoise(733), n3 = gnoise(734);
    return (u, v, o) => {
      const w = fbmT(n1, u, v, 12, 2) * 0.004, a = A(u + w, v - w), r = hash1(a.id + 3), r2 = hash1(a.id + 61), e = Math.min(a.ex, a.ey) * 1024, g = sm(2, 7, e + fbmT(n2, u, v, 40, 2) * 2.5);
      const lo = fbmT(n3, u, v, 6, 4), fc = fbmT(n2, u, v, 30, 4), k = (0.72 + 0.32 * r) * (0.92 + 0.14 * lo + 0.12 * fc);
      o.r = mix(0.2, (0.47 + r2 * 0.05) * k, g); o.g = mix(0.18, 0.445 * k, g); o.b = mix(0.15, (0.405 - r2 * 0.02) * k, g);
      o.h = g * 7 + sm(6, 40, e) * 3 + fc * 2 + lo * 4 + (a.lx - 0.15) * (r - 0.5) * 18; o.ro = 0.8 - 0.14 * sm(0, 0.5, lo) + 0.1 * (1 - g); o.ao = 0.45 + 0.55 * g;
    };
  } },
  houseCloth: { w: 256, h: 256, *make() {
    const n1 = gnoise(741), n2 = gnoise(742);
    return (u, v, o) => {
      const N = 32, a = u * N, b = v * N, i = Math.floor(a), j = Math.floor(b), x = a - i - 0.5, y = b - j - 0.5, over = (i + j) & 1, w = Math.sqrt(Math.max(0, 1 - 4 * (over ? x * x : y * y))), l = over ? 1 - Math.abs(y) * 1.1 : 1 - Math.abs(x) * 1.1;
      const s = 0.9 + 0.2 * hash1(over ? i * 3 + 1 : j * 5 + 700) - 0.1, z = fbmT(n1, u, v, 16, 3), f = fbmT(n2, u, v, 4, 3), k = (0.62 + 0.36 * w * l) * s * (0.95 + 0.1 * z) * (0.95 + 0.1 * f);
      o.r = o.g = o.b = 0.9 * k; o.h = w * l * 3.2 + z * 0.6; o.ro = 0.95; o.ao = 0.7 + 0.3 * w;
    };
  } },
  houseLeather: { w: 256, h: 256, *make() {
    const V1 = voro(751, 34, 0.9), n1 = gnoise(752), n2 = gnoise(753);
    return (u, v, o) => { const q = V1(u, v), e = sm(0.02, 0.22, q.f2 - q.f1), lo = fbmT(n1, u, v, 3, 4), f = fbmT(n2, u, v, 20, 3), k = (0.78 + 0.2 * e) * (0.9 + 0.2 * lo) * (0.95 + 0.08 * f);
      o.r = 0.62 * k; o.g = 0.6 * k; o.b = 0.58 * k; o.h = e * 1.8 + f + lo * 2; o.ro = 0.62 + 0.14 * f - 0.1 * lo; o.ao = 0.8 + 0.2 * e; };
  } },
  // worked metal, worn: brass (dark in its recesses, bright where it rubs, a green bloom here and there) and iron (rust)
  brass: { w: 512, h: 512, *make() { return metalPx(341, 'brass'); } },
  iron: { w: 512, h: 512, *make() { return metalPx(351, 'iron'); } },
  // the temple's wall: courses of dressed violet stone, tooled faces, chipped arrises, rain-dark streaks, mortar with salts and moss
  templeWall: { w: 1024, h: 1024, *make() {
    const N = [gnoise(401), gnoise(402), gnoise(403), gnoise(404)], n5 = gnoise(405), n6 = gnoise(406), A = ashlar(407, 4, [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], 0.75, 1.5);
    return (u, v, o) => {
      const B = A(u * 4, v * 4), rr = hash1(B.id + 11), chip = fbmT(n5, u, v, 20, 3) * 0.022 + fbmT(n6, u, v, 80, 2) * 0.006, e = Math.min(B.ex, B.ey) + chip - 0.012;
      const face = sm(0, 0.03, e), px = B.lx / B.bw * 2 - 1, py = B.ly / B.bh * 2 - 1, pil = (1 - px * px) * (1 - py * py);
      stoneFace(N, u, v, o, [0.34, 0.32, 0.37], 4, B.lx, B.ly, rr * 3, rr);
      if (face < 1) { const mt = fbmT(n6, u, v, 64, 3), salt = sm(0.25, 0.6, fbmT(n5, u + 0.3, v, 10, 3)), moss = sm(0.3, 0.6, fbmT(N[3], u + 0.6, v, 6, 3));
        const mr = mix(mix(0.15, 0.4, salt), 0.15, moss) * (0.9 + 0.2 * mt), mg = mix(mix(0.14, 0.39, salt), 0.21, moss) * (0.9 + 0.2 * mt), mb = mix(mix(0.16, 0.37, salt), 0.08, moss) * (0.9 + 0.2 * mt);
        o.r = mix(mr, o.r, face); o.g = mix(mg, o.g, face); o.b = mix(mb, o.b, face); o.ro = mix(0.95, o.ro, face); }
      o.h = face * (7 + pil * 1.2 + o.h) + (1 - face) * fbmT(n6, u, v, 64, 2) * 1.2; o.ao = (0.45 + 0.55 * face) * o.ao;
    };
  } },
  // its floor: big flags worn smooth and dark by feet, their edges rounded, a crack or two, grime and mould in the joints
  templeFloor: { w: 1024, h: 1024, *make() {
    const N = [gnoise(411), gnoise(412), gnoise(413), gnoise(414)], n5 = gnoise(415), n6 = gnoise(416), A = ashlar(417, 4, [1.35, 1.3, 1.35], 1.0, 1.7);
    return (u, v, o) => {
      const B = A(u * 4, v * 4), rr = hash1(B.id + 5), chip = fbmT(n5, u, v, 16, 3) * 0.035, e = Math.min(B.ex, B.ey) + chip - 0.025;
      const face = sm(0, 0.05, e), crack = 0;
      stoneFace(N, u, v, o, [0.26, 0.235, 0.285], 4, B.lx, B.ly, rr * 3, rr);
      const worn = sm(0.08, 0.35, e); o.ro = mix(Math.max(0.78, o.ro), 0.66, worn * 0.5);
      const gr = (1 - face) + crack, gm = sm(0.2, 0.6, fbmT(n5, u + 0.4, v, 8, 3));
      if (gr > 0) { const g2 = Math.min(1, gr); o.r = mix(o.r, mix(0.08, 0.09, gm), g2); o.g = mix(o.g, mix(0.07, 0.095, gm), g2); o.b = mix(o.b, mix(0.085, 0.065, gm), g2); o.ro = mix(o.ro, 0.9, g2); }
      o.h = face * (10 + o.h) - crack * 6 + (1 - face) * fbmT(n6, u, v, 64, 2); o.ao = (0.4 + 0.6 * face) * (1 - 0.5 * crack) * o.ao;
    };
  } },
  // dressed stone with no joints (a column's drums, plinths, the arch's ring, the parapets)
  templeStone: { w: 512, h: 512, *make() {
    const N = [gnoise(421), gnoise(422), gnoise(423), gnoise(424)];
    return (u, v, o) => { stoneFace(N, u, v, o, [0.34, 0.31, 0.38], 2, u * 2, v * 2, 0.7, 0.5); o.h *= 1.5; };
  } },
  // four carved panels (a 2 x 2 atlas): a framed slab, runes cut in rows above and below, the sigil between; the grooves' floors glow
  runes: { w: 1024, h: 1024, emi: true, *make() {
    const N = [gnoise(431), gnoise(432), gnoise(433), gnoise(434)], R0 = 436, n5 = gnoise(435);
    const draw = (x) => { const R = rng(R0); for (let q = 0; q < 4; q++) { const ox = (q & 1) * 512, oy = (q >> 1) * 512;
      x.strokeRect(ox + 34, oy + 34, 444, 444); x.strokeRect(ox + 48, oy + 48, 416, 416);
      for (let i = 0; i < 6; i++) { drawRune(x, ox + 92 + i * 65.6, oy + 96, 58, R); drawRune(x, ox + 92 + i * 65.6, oy + 416, 58, R); }
      drawSigil(x, ox + 256, oy + 256, 108, R, 12); } };
    const G = strokeMask(1024, 1024, draw, 9, 2.6); yield; const E = strokeMask(1024, 1024, draw, 3, 1.4); yield;
    return (u, v, o) => {
      const i = Math.min(1023, (u * 1024) | 0), j = Math.min(1023, (v * 1024) | 0), g = G[j * 1024 + i], e = E[j * 1024 + i];
      const lx = frac(u * 2), ly = frac(v * 2), ed = Math.min(lx, 1 - lx, ly, 1 - ly) * 512, rim = sm(0, 14, ed + fbmT(n5, u, v, 24, 2) * 4);
      stoneFace(N, u, v, o, [0.36, 0.32, 0.4], 4, lx, ly, 0.4, hash1(((u * 2) | 0) + ((v * 2) | 0) * 2));
      const k = 1 - 0.55 * g; o.r *= k; o.g *= k * 0.95; o.b *= k * 1.02; o.ro = mix(o.ro, 0.95, g);
      o.h = rim * (8 + o.h) - g * 10; o.ao = (1 - 0.6 * g) * (0.5 + 0.5 * rim); o.e = e * 0.95 + g * 0.12;
    };
  } },
  // the great sigil cut in a round slab (the floor's circle of power, the roundel over the arch)
  circle: { w: 1024, h: 1024, emi: true, *make() {
    const N = [gnoise(441), gnoise(442), gnoise(443), gnoise(444)];
    const draw = (x) => { const R = rng(445); x.beginPath(); x.arc(512, 512, 490, 0, 6.2832); x.stroke(); drawSigil(x, 512, 512, 440, R, 22);
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.2832 - Math.PI / 2; x.beginPath(); x.arc(512 + Math.cos(a) * 290, 512 + Math.sin(a) * 290, 26, 0, 6.2832); x.stroke(); } };
    const G = strokeMask(1024, 1024, draw, 13, 3.2); yield; const E = strokeMask(1024, 1024, draw, 4.5, 1.8); yield;
    return (u, v, o) => {
      const i = Math.min(1023, (u * 1024) | 0), j = Math.min(1023, (v * 1024) | 0), g = G[j * 1024 + i], e = E[j * 1024 + i];
      stoneFace(N, u, v, o, [0.35, 0.32, 0.39], 3, u, v, 0.3, 0.5);
      const k = 1 - 0.55 * g; o.r *= k; o.g *= k; o.b *= k; o.ro = mix(o.ro, 0.95, g);
      o.h = o.h - g * 12; o.ao = 1 - 0.6 * g; o.e = e * 0.95 + g * 0.12;
    };
  } }
};
function metalPx(seed, kind) {
  const n1 = gnoise(seed), n2 = gnoise(seed + 1), n3 = gnoise(seed + 2), n4 = gnoise(seed + 3), V = voro(seed + 4, 48, 1), R = rng(seed + 5);
  const S = strokeMask(512, 512, (x) => { for (let i = 0; i < 260; i++) { const px = R() * 512, py = R() * 512, a = R() * 6.28, l = 8 + R() * 50; x.globalAlpha = 0.25 + R() * 0.6; x.lineWidth = 0.5 + R() * 1.1;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); } } }, 1, 0);
  const brass = kind === 'brass';
  return (u, v, o) => {
    const base = fbmT(n1, u, v, 4, 5), wear = fbmT(n2, u, v, 8, 4), q = V(u, v), pit = q.r < 0.1 && q.f1 < 0.2 ? 1 - q.f1 / 0.2 : 0, s = S[((v * 512) | 0) * 512 + ((u * 512) | 0)];
    const grime = sm(0.3, 0.8, fbmT(n3, u, v, 6, 4)) * 0.5, spot = sm(0.45, 0.75, fbmT(n4, u, v, 5, 4)) * (brass ? 0.55 : 0.8);
    const k = (0.84 + 0.16 * base) * (1 - 0.35 * pit) * (1 + 0.2 * s);
    let r = (brass ? 0.86 : 0.5) * k, g = (brass ? 0.67 : 0.5) * k, b = (brass ? 0.37 : 0.51) * k, ro = (brass ? 0.32 : 0.42) + 0.18 * wear - 0.12 * s, me = 1;
    r = mix(r, 0.1, grime * 0.75); g = mix(g, 0.08, grime * 0.75); b = mix(b, 0.06, grime * 0.75); ro = mix(ro, 0.85, grime * 0.8); me = mix(me, 0.4, grime * 0.8);
    if (brass) { r = mix(r, 0.26, spot * 0.8); g = mix(g, 0.4, spot * 0.8); b = mix(b, 0.32, spot * 0.8); }
    else { r = mix(r, 0.4, spot * 0.85); g = mix(g, 0.2, spot * 0.85); b = mix(b, 0.09, spot * 0.85); }
    ro = mix(ro, 0.95, spot * 0.85); me = mix(me, 0, spot * 0.85);
    o.r = r; o.g = g; o.b = b; o.ro = ro; o.me = me; o.ao = 1 - 0.5 * pit; o.h = base * 1.5 - pit * 3 + spot * 1.2 + wear * 0.5;
  };
}
// make a surface (once a page: the bytes are kept), a slice a step
function* surfMake(name) {
  if (SURF[name]) return SURF[name];
  const r = RECIPES[name], w = r.w, h = r.h, px = yield* r.make(), H = new Float32Array(w * h), col = new Uint8Array(w * h * 4), orm = new Uint8Array(w * h * 4), emi = r.emi ? new Uint8Array(w * h * 4) : null;
  const o = { h: 0, r: 0, g: 0, b: 0, ro: 1, me: 0, ao: 1, e: 0 }, c8 = (x) => x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0;
  let t0 = performance.now();
  for (let j = 0; j < h; j++) {
    const v = (j + 0.5) / h;
    for (let i = 0; i < w; i++) {
      o.ao = 1; o.me = 0; o.e = 0; px((i + 0.5) / w, v, o); const k = j * w + i, q = k * 4;
      H[k] = o.h; col[q] = c8(o.r); col[q + 1] = c8(o.g); col[q + 2] = c8(o.b); col[q + 3] = 255; orm[q] = c8(o.ao); orm[q + 1] = c8(o.ro); orm[q + 2] = c8(o.me); orm[q + 3] = 255;
      if (emi) { const e = c8(o.e); emi[q] = emi[q + 1] = emi[q + 2] = e; emi[q + 3] = 255; }
    }
    if (performance.now() - t0 > SLICE) { yield; t0 = performance.now(); }
  }
  const nrm = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const jr = j * w, jn = ((j + 1) % h) * w, jp = ((j + h - 1) % h) * w;
    for (let i = 0; i < w; i++) {
      const dx = (H[jr + (i + 1) % w] - H[jr + (i + w - 1) % w]) * 0.5, dy = (H[jn + i] - H[jp + i]) * 0.5, l = Math.sqrt(dx * dx + dy * dy + 1), q = (jr + i) * 4;
      nrm[q] = (-dx / l * 0.5 + 0.5) * 255; nrm[q + 1] = (-dy / l * 0.5 + 0.5) * 255; nrm[q + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[q + 3] = 255;
    }
    if (performance.now() - t0 > SLICE) { yield; t0 = performance.now(); }
  }
  return (SURF[name] = { w, h, col, nrm, orm, emi });
}
function surfTex(T, S, which, rep) {
  const t = new T.DataTexture(S[which], S.w, S.h, T.RGBAFormat, T.UnsignedByteType);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (which === 'col' || which === 'emi') t.colorSpace = T.SRGBColorSpace;
  if (rep) t.repeat.set(rep[0], rep[1]); t.needsUpdate = true; return t;
}
// what bright metal mirrors down here: a dark rock vault, the warm glow of lamps low round it (an equirectangular picture, once a page)
let ENVC = null;
function envCanvas() {
  if (ENVC) return ENVC;
  const W = 256, H = 128, c = canvas(W, H), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1a1510'); g.addColorStop(0.4, '#4a3a2a'); g.addColorStop(0.55, '#6a5038'); g.addColorStop(0.7, '#3a2c20'); g.addColorStop(1, '#201810'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const R = rng(77); x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) { const px = R() * W, py = H * (0.35 + R() * 0.3), r = 16 + R() * 30, gg = x.createRadialGradient(px, py, 0, px, py, r); gg.addColorStop(0, 'rgba(255,190,110,0.9)'); gg.addColorStop(1, 'rgba(255,140,60,0)'); x.fillStyle = gg; x.fillRect(px - r, py - r, r * 2, r * 2); }
  return (ENVC = c);
}
// hewn rock as a height (units): chunks of cs across, each a low pyramid of five planar faces, the highest of them standing (faceted,
// cracked between, no two alike)
function facets(seed, cs) {
  return (x, y) => {
    const X = x / cs, Y = y / cs, xi = Math.floor(X), yi = Math.floor(Y); let best = -1e9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, hs = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ seed) | 0, sx = cx + 0.15 + 0.7 * hash1(hs), sy = cy + 0.15 + 0.7 * hash1(hs + 1), dx = X - sx, dy = Y - sy;
      let m = -1e9; const a0 = hash1(hs + 2) * 6.2832;
      for (let f = 0; f < 5; f++) { const a = a0 + f * 1.2566 + (hash1(hs + 4 + f) - 0.5) * 0.7; m = Math.max(m, dx * Math.cos(a) + dy * Math.sin(a)); }
      const v = (hash1(hs + 3) - 0.5) * 0.45 - m * (0.5 + 0.35 * hash1(hs + 9)); if (v > best) best = v;
    }
    return best * cs;
  };
}
// the mine cart and any other model shipped beside the page (idle/models/scenery-<name>.js sets window.DCIdleScenery[name])
const MODEL_ST = {};
// geometries joined into one (not indexed): positions, normals, uvs; the parts are freed
function joinGeos(T, list) {
  const L = list.map(g => { const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose(); if (!q.attributes.normal) q.computeVertexNormals(); return q; });
  const nv = L.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2); let o = 0;
  for (const g of L) { const c = g.attributes.position.count; pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3); nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2); o += c; g.dispose(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.computeBoundingSphere(); return g;
}
function b64(s, Type) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }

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
    K.ref.banner = bGeo;   // (the Drilled Ranks' wind tugs at it: HAZARDS.human)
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
    // (the stone made here at full detail - dressed courses, worn flags, plain ashlar, the carved panels and the round sigil - not the game's
    // 64-pixel pattern; the runes' grooves glow from their floors, slowly, as if something breathed behind the stone)
    const wall = yield* K.surface('templeWall', { rep: [1 / 4, 1 / 4], vc: true, metal: 0, tint: [0.92, 0.9, 0.95] });
    const floor = yield* K.surface('templeFloor', { rep: [1 / 4, 1 / 4], vc: true, metal: 0, tint: [0.66, 0.6, 0.74] });
    const rock = yield* K.surface('templeStone', { rep: [1 / 2, 1 / 2], vc: true, metal: 0 });
    const rune = yield* K.surface('runes', { metal: 0, vc: true, glow: 0x9a48e8, glowK: 1.0 });
    const circ = yield* K.surface('circle', { metal: 0, glow: 0xa868ff, glowK: 1.5 });
    const sig = circ.clone(); sig.emissive.setHex(0x86e060); sig.emissiveIntensity = 1.2;
    K.anim((t) => { const b = 0.5 + 0.5 * Math.sin(t * 0.7), c = 0.5 + 0.5 * Math.sin(t * 0.9 + 1.3); rune.emissiveIntensity = 0.45 + 0.6 * b * b; circ.emissiveIntensity = 0.9 + 0.8 * c; sig.emissiveIntensity = 0.7 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.55 + 2)); });
    const fa = (x, z) => ramp((z - ZW) / 1.2, 0.45) * (1 + 0.6 * Math.exp(-((x - CX) ** 2) / 4 - ((z - Z1) ** 2) / 2));
    yield;
    // the floor, open at the back where the stair goes down
    K.ground({ mat: floor, x0: -26, x1: X0, z0: ZW, z1: 24, step: 0.5, uv: { s: 1 }, vary: 0.2, seed: 103, ao: fa });
    K.ground({ mat: floor, x0: X1, x1: 28, z0: ZW, z1: 24, step: 0.5, uv: { s: 1 }, vary: 0.2, seed: 103, ao: fa });
    K.ground({ mat: floor, x0: X0, x1: X1, z0: Z1, z1: 24, step: 0.5, uv: { s: 1 }, vary: 0.2, seed: 103, ao: fa });
    yield;
    // the stair: down from the floor's edge toward the wall, into the arch; parapets either side
    const SN = 9, SD = (Z1 - ZW) / SN;
    for (let i = 0; i < SN; i++) { const y = -0.2 * (i + 1), z1 = Z1 - SD * i, z0 = z1 - SD; K.block(floor, X0, -3, z0, X1, y, z1, () => 0.12 + 0.7 * Math.max(0, 1 - i / SN) ** 1.5); }
    K.block(rock, X0 - 0.3, -3, ZW, X0, 0.35, Z1, () => 0.4); K.block(rock, X1, -3, ZW, X1 + 0.3, 0.35, Z1, () => 0.4);
    yield;
    // the back wall, and the great arch the stair runs down into, its depths lit from below
    const AO = (u, y) => ramp((y + 2) / 0.4, 0.4) * (0.55 + 0.45 * Math.max(0.03, 1 - Math.max(0, y) / 8) ** 1.5);
    yield;
    // (the plain courses climb into the dark; low on them, slabs set in moulded frames, the runes cut deep in them)
    for (let x = -26; x < 28; x += 2) if (x + 2 <= -2 || x >= 4) K.wall({ mat: wall, x0: x, x1: x + 2, z: ZW, h: H, ao: AO });
    { let q = 0; for (const cx of [-4.0, 4.95, -9.9, 11.0, -15.6, 16.6]) if (K.seen(cx)) {
      const y0 = 0.35, w = 1.56, h = 1.86, ce = q++ % 4, g = K.S.rbox(w, h, 0.07, 0.012).clone();
      const U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, (Math.min(1, Math.max(0, P.getX(i) / w + 0.5)) + (ce & 1)) * 0.5, (Math.min(1, Math.max(0, P.getY(i) / h + 0.5)) + (ce >> 1)) * 0.5);
      aoAttr(T, g, (xx, y) => AO(0, y + y0 + h / 2) * 1.1); K.add(new T.Mesh(g, rune), { at: [cx, y0 + h / 2, ZW + 0.035], cast: true, merge: true });
      // (its frame: a moulded sill and head, plain jambs)
      K.block(rock, cx - w / 2 - 0.12, y0 - 0.16, ZW, cx + w / 2 + 0.12, y0 - 0.02, ZW + 0.14, (xx, y) => AO(0, y) * 0.95);
      K.block(rock, cx - w / 2 - 0.12, y0 + h + 0.02, ZW, cx + w / 2 + 0.12, y0 + h + 0.16, ZW + 0.12, (xx, y) => AO(0, y));
      for (const sd of [-1, 1]) K.block(rock, cx + sd * (w / 2 + 0.02) - (sd > 0 ? 0 : 0.08), y0 - 0.02, ZW, cx + sd * (w / 2 + 0.02) + (sd > 0 ? 0.08 : 0), y0 + h + 0.02, ZW + 0.1, (xx, y) => AO(0, y));
    } }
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
    for (const [x, y] of [[-4.0, 2.75], [4.95, 2.75], [-12.8, 1.2], [13.8, 1.2]]) K.furn('banner', x, ZW + 0.01, { y, scale: 0.6, tint: [0.45, 0.25, 0.75] }); yield;
    // the circle of power: a round slab let into the floor, the sigil cut in it
    { const g = new T.CylinderGeometry(1.72, 1.78, 0.06, 72, 1); aoAttr(T, g, () => 0.8); const me = new T.Mesh(g, [rock, circ, rock]); K.add(me, { at: [5.9, 0.012, -2.75], receive: true }); }
    K.light(5.9, 0.6, -2.75, 0xa060ff, 1.2, 5, 0.1);
    yield;
    // over the arch: the cult's great sigil, burning faintly in the stone, and its hangings either side
    { const g = new T.CylinderGeometry(2.0, 2.06, 0.14, 72, 1); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI); aoAttr(T, g, () => 0.7); const me = new T.Mesh(g, [rock, sig, rock]); K.add(me, { at: [CX, 6.9, ZW + 0.07], receive: true, cast: true });
      const rg = new T.TorusGeometry(2.1, 0.09, 10, 72); aoAttr(T, rg, () => 0.75); K.add(new T.Mesh(rg, rock), { at: [CX, 6.9, ZW + 0.08], merge: true }); }
    for (const x of [CX - 3.0, CX + 3.0]) K.furn('banner', x, ZW + 0.01, { y: 3.6, scale: 1.1, tint: [0.4, 0.22, 0.7] }); yield;
    yield;
    // candles along the walls and the altar, skulls, cobwebs
    const B = K.bones(); yield;
    for (const [x, z] of [[AX - 0.5, AZ + 0.45], [AX + 0.5, AZ + 0.45], [AX - 1.15, AZ + 0.75], [AX + 1.15, AZ + 0.75], [-3.8, ZW + 0.35], [-1.0 - 2, ZW + 0.4], [3.4 + 1, ZW + 0.35], [5.2, ZW + 0.4], [9.3, ZW + 0.35], [-9.8, ZW + 0.4]]) if (K.seen(x)) B.candles(x, z, Math.abs(z - AZ) < 1 && Math.abs(x - AX) < 1.5 ? (Math.abs(z - AZ) < 0.6 ? 0.24 : 0.12) : 0, (x * 31) | 0);
    for (let i = 0; i < K.n(8); i++) { const x = -11 + R() * 24, z = -4.5 + R() * 1.6; if (K.clear(x, z, 0.4) && (x < X0 - 0.5 || x > X1 + 0.5) && Math.hypot(x - 5.9, z + 2.75) > 2.1) B.heap(x, z, R() * 6, 190 + i); }
    K.add(B.build(), { cast: false });
    K.prop('cobweb', -4.8, -3.6, { seed: 3 }); K.prop('skulls', 10.6, -3.0, { seed: 7 }); yield;
    yield;
    // chains hanging out of the dark of the vault
    const iron = K.metal({ col: 0x3a3640, spec: 0x242228, shine: 18, seed: 5 });
    for (const [x, z, l] of [[-3.4, -2.8, 4.5], [-0.9, -3.4, 6.5], [4.4, -3.0, 5], [5.6, -3.6, 7], [-6.0, -2.4, 6], [9.0, -2.8, 5.5], [-9.4, -3.0, 4.6]]) if (K.seen(x)) K.chain(x, 13, z, l, iron);
    K.motes({ n: K.n(120), x0: -4, x1: 5, z0: -5, z1: -1, y0: -1, y1: 3, col: 0xb8ff90, size: 0.025 });
  }
};

/* The Clockwork Mine - machines still digging for no one: a great stope hewn out of ore-veined rock, held up by timbering bolted and
   strapped with iron. A mine track runs along it behind the battle, an ore cart standing on it; a winding engine of cast wheels turns
   on its frame at the back with no hand at it (its axles in flanged bearings on a cross timber, the drum behind winding its rope into
   the dark), a second train of wheels grinds on a board against the face; a smith's forge glows by its anvil; standing lanterns light
   it; a gallery of planks runs along the face high up, with a ladder; quartz and gold vein the rock, coal grit on the floor */
REGIONS.construct = {
  name: 'The Clockwork Mine',
  look: { fog: 0x100c09, near: 3, far: 17 },
  build: function* (K) {
    const T = K.T, R = K.rng(111), N = vnoise(113), ZB = -5.0, hi = K.q.density >= 1, mid = K.q.density > 0.5;
    const RY = (x, z) => 8.6 + 1.6 * fbm(N, x * 0.22 + 20, z * 0.22) + Math.max(0, z) * 0.08;
    const cart = K.model('minecart'), cart0 = cart.next();   // (its file starts loading now; it is wanted at the end)
    const rock = yield* K.surface('mineRock', { rep: [1 / 3.2, 1 / 3.2], vc: true, ns: 0.9 });
    const dirt = yield* K.surface('mineFloor', { rep: [1 / 3, 1 / 3], vc: true, ns: 0.8 });
    const wood = yield* K.surface('wood', { rep: [1 / 0.42, 1 / 1.7], vc: true, ns: 0.7, metal: 0, tint: [0.78, 0.74, 0.7] });
    const brass = yield* K.surface('brass', { rep: [2.2, 2.2], vc: true, env: 1.6 });
    const iron = yield* K.surface('iron', { rep: [2.2, 2.2], vc: true, env: 1.2, metal: 0.85 });
    K.ground({ mat: dirt, x0: -26, x1: 28, z0: ZB - 0.5, z1: 24, step: 0.5, uv: { s: 1, r: 0.35 }, vary: 0.22, seed: 115, ao: (x, z) => ramp((z - ZB) / 1.6, 0.45) });
    yield;
    // the rock face: hewn in chunks with planar faces (real relief, its own shadows), bulging and leaning, climbing into the dark
    const FA = facets(117, 0.85), FB = facets(119, 0.32);
    const dz = (x, y) => (fbm(N, x * 0.3, y * 0.3) - 0.5) * 1.1 + FA(x, y) * 0.9 + FB(x + 3.1, y) * 0.35 - y * 0.05;
    const fao = (x, y, d) => ramp((y + 0.4) / 0.8, 0.45) * Math.max(0.06, 1 - y / 10) ** 1.2 * Math.min(1.2, 0.72 + d * 0.5);
    const st = hi ? 0.085 : mid ? 0.14 : 0.24;
    yield* K.rockFaceG({ mat: rock, x0: -14, x1: 16, y0: -0.5, y1: 7.5, z: ZB, step: st, uv: 1, dz, ao: fao }); yield;
    K.rockFace({ mat: rock, x0: -14, x1: 16, y0: 7.5, y1: 12, z: ZB, step: 0.35, uv: 1, dz, ao: fao });
    K.rockFace({ mat: rock, x0: -26, x1: -14, y0: -0.5, y1: 12, z: ZB, step: 0.35, uv: 1, dz, ao: fao });
    K.rockFace({ mat: rock, x0: 16, x1: 28, y0: -0.5, y1: 12, z: ZB, step: 0.35, uv: 1, dz, ao: fao });
    K.roof({ mat: rock, x0: -26, x1: 28, z0: ZB - 1.5, z1: 18, step: 0.6, uv: 1, y: (x, z) => RY(x, z) + FA(x, z) * 0.5, ao: () => 0.25 });
    yield;
    // the timbering: posts along the face under a running cap, struts, iron straps and bolts at every joint, frames across the stope
    const PX = [-14, -10.2, -6.4, -2.6, 4.6, 8.4, 12.2, 16], WA = (x, y) => ramp(y / 0.4, 0.55) * 0.85, CZ = ZB + 0.5;
    for (const x of PX) { if (!K.seen(x)) continue; K.beam(wood, x - 0.13, 0, ZB + 0.25, x + 0.13, 2.9, CZ, WA); }
    K.beam(wood, -16, 2.9, ZB + 0.2, 18, 3.16, ZB + 0.55, () => 0.6);
    const strut = (x, y, z, len, ang, w) => { const me = K.beam(wood, -w / 2, -len / 2, -w / 2, w / 2, len / 2, w / 2, () => 0.75); me.position.set(x, y, z); me.rotation.z = ang; return me; };
    for (const x of PX) { if (!K.seen(x)) continue;
      for (const s of [-1, 1]) strut(x + s * 0.34, 2.6, ZB + 0.37, 0.95, s * 0.72, 0.1);
      if (mid) { K.strap(x, 2.92, CZ, 0.075, 0.42, iron); K.strap(x, 1.2, CZ, 0.3, 0.06, iron); } }
    for (const x of [-7.2, 8.0]) { K.beam(wood, x - 0.13, 0, ZB + 0.2, x + 0.13, 3.2, ZB + 0.46, WA); K.beam(wood, x - 0.13, 0, 1.6, x + 0.13, 3.2, 1.86, WA); K.beam(wood, x - 0.15, 3.2, ZB + 0.15, x + 0.15, 3.48, 2.0, () => 0.55);
      if (mid) for (const z of [ZB + 0.46, 1.86]) K.strap(x, 3.2, z, 0.08, 0.5, iron); }
    yield;
    // the gallery high on the face: planks on brackets, a rail, a ladder up to it
    const GY = 4.6;
    K.beam(wood, -12, GY, ZB + 0.2, 14, GY + 0.08, ZB + 1.1, () => 0.5);
    for (let x = -12; x <= 14; x += 2.2) { if (!K.seen(x)) continue; K.beam(wood, x - 0.06, GY + 0.08, ZB + 1.0, x + 0.06, GY + 0.95, ZB + 1.1, () => 0.55); const me = K.beam(wood, -0.045, -0.6, -0.045, 0.045, 0.6, 0.045, () => 0.5); me.position.set(x, GY - 0.45, ZB + 0.65); me.rotation.x = -0.75; }
    K.beam(wood, -12, GY + 0.86, ZB + 1.02, 14, GY + 0.95, ZB + 1.1, () => 0.6);
    { const LX = 10.6; for (const s of [-1, 1]) K.beam(wood, LX + s * 0.22 - 0.04, 0, ZB + 1.15, LX + s * 0.22 + 0.04, GY + 0.9, ZB + 1.23, WA); for (let y = 0.3; y < GY + 0.6; y += 0.32) K.beam(wood, LX - 0.22, y, ZB + 1.16, LX + 0.22, y + 0.05, ZB + 1.22, () => 0.6); }
    yield;
    // the track along the stope, behind the battle
    K.rails({ x0: -18, x1: 20, z: -2.95, gauge: 0.34, iron, wood });
    yield;
    // the winding engine: posts and a cross timber; on it, in flanged bearings, a great wheel and its pinion meshing (pitch circles touching,
    // the pinion turned so a tooth meets a gap), the great wheel's shaft running back through to the rope drum between the posts
    const spin = [], EX = 1.4, EZ = ZB + 0.95, EY = 1.95, GZ = -3.05;
    const mesh2 = (a, b) => { const al = Math.atan2(b.y - a.y, b.x - a.x); return { k: -a.n / b.n, c: al + Math.PI - Math.PI / b.n + al * a.n / b.n, a }; };
    const gear = (x, y, z, m, n, mat, arms) => { const g = K.gear2({ m, n, th: Math.max(0.07, m * 2.6), mat, arms }); g.position.set(x, y, z); K.add(g, { cast: true }); const q = { g, x, y, n, rp: g.userData.rp }; return q; };
    const G1 = gear(EX - 0.5, EY, GZ, 0.055, 36, brass), rp1 = G1.rp; yield;
    const G2 = gear(EX - 0.5 + rp1 + 0.055 * 7, EY, GZ, 0.055, 14, iron); yield;
    const FL = G1.x - rp1 - 0.4, FR = G2.x + G2.rp + 0.35, FW = FR - FL;
    for (const xx of [FL, FR]) { K.beam(wood, xx - 0.13, 0, EZ - 0.35, xx + 0.13, 3.4, EZ - 0.1, WA); K.beam(wood, xx - 0.13, 0, EZ + 0.3, xx + 0.13, 3.4, EZ + 0.55, WA); }
    K.beam(wood, FL - 0.25, 3.4, EZ - 0.38, FR + 0.25, 3.62, EZ + 0.58, () => 0.6);
    K.beam(wood, FL - 0.17, EY - 0.13, EZ + 0.55, FR + 0.17, EY + 0.13, EZ + 0.79, () => 0.7);
    K.beam(wood, FL - 0.17, EY - 0.13, EZ - 0.6, FR + 0.17, EY + 0.13, EZ - 0.36, () => 0.5);
    for (const s of [-1, 1]) { const me = K.beam(wood, -0.06, -0.62, -0.06, 0.06, 0.62, 0.06, () => 0.7); me.position.set(s < 0 ? FL + 0.42 : FR - 0.42, 2.92, EZ + 0.62); me.rotation.z = s * 0.85; }
    if (mid) for (const xx of [FL, FR]) { K.strap(xx, EY, EZ + 0.79, 0.07, 0.5, iron); K.strap(xx, 3.42, EZ + 0.58, 0.07, 0.4, iron); }
    const M2 = mesh2(G1, G2);
    for (const q of [G1, G2]) K.bearing(q.x, q.y, EZ + 0.79, q === G1 ? 0.05 : 0.035, iron, { shaft: q === G1 ? 0.0 : 0.3 });
    { const sg = new T.CylinderGeometry(0.05, 0.05, 1.5, 20); sg.rotateX(Math.PI / 2); K.add(new T.Mesh(sg, iron), { at: [G1.x, EY, EZ - 0.05], merge: true, cast: true });
      const dg = new T.CylinderGeometry(0.3, 0.3, 0.62, 32, 1); dg.rotateX(Math.PI / 2); const U = dg.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getY(i) * 0.62, U.getX(i) * 1.9);
      const drum = new T.Mesh(dg, wood); drum.position.set(G1.x, EY, EZ + 0.1); K.add(drum, { cast: true, merge: true });
      for (const dz2 of [-0.31, 0, 0.31]) { const bg = new T.TorusGeometry(0.302, 0.014, 6, 40); K.add(new T.Mesh(bg, iron), { at: [G1.x, EY, EZ + 0.1 + dz2], merge: true }); }
      const fl = new T.CylinderGeometry(0.4, 0.4, 0.04, 32); fl.rotateX(Math.PI / 2); for (const dz2 of [-0.33, 0.33]) K.add(new T.Mesh(fl.clone(), wood), { at: [G1.x, EY, EZ + 0.1 + dz2], merge: true, cast: true }); fl.dispose(); }
    const rope = new T.MeshStandardMaterial({ color: 0x2a2014, roughness: 0.95, metalness: 0 });
    K.add(new T.Mesh(new T.CylinderGeometry(0.022, 0.022, RY(EX, EZ) - EY, 8), rope), { at: [G1.x + 0.3, (RY(EX, EZ) + EY) / 2, EZ + 0.1], merge: true });
    // the train on the face: a board of planks bolted to the rock, three wheels in a row on it
    const FX = -9.0, FY = 3.5, FZ = ZB + 1.0;
    if (K.seen(FX)) {
      for (let i = 0; i < 4; i++) K.beam(wood, FX - 1.6 + i * 0.8, FY - 1.25, FZ - 0.42, FX - 0.82 + i * 0.8, FY + 1.1, FZ - 0.3, () => 0.7);
      for (const y of [FY - 0.95, FY + 0.8]) K.beam(wood, FX - 1.7, y - 0.07, FZ - 0.5, FX + 1.7, y + 0.07, FZ - 0.42, () => 0.6);
      const F1 = gear(FX, FY, FZ, 0.05, 28, iron); yield;
      const a2 = -0.55, d2 = F1.rp + 0.05 * 13 / 2, F2 = gear(FX + Math.cos(a2) * d2, FY + Math.sin(a2) * d2, FZ + 0.04, 0.05, 13, brass);
      const a3 = Math.PI + 0.4, d3 = F1.rp + 0.05 * 11 / 2, F3 = gear(FX + Math.cos(a3) * d3, FY + Math.sin(a3) * d3, FZ + 0.04, 0.05, 11, brass); yield;
      for (const q of [F1, F2, F3]) K.bearing(q.x, q.y, FZ - 0.3, 0.03, iron, { shaft: 0.3 });
      spin.push([F1.g, 0.16, 0], [F2.g, mesh2(F1, F2), 0], [F3.g, mesh2(F1, F3), 0]);
    }
    spin.push([G1.g, 0.22, 0], [G2.g, M2, 0]);
    K.anim((t) => { for (const s of spin) { const g = s[0]; if (typeof s[1] === 'number') g.rotation.z = s[2] + t * s[1]; else { const M = s[1], drv = M.a.g.rotation.z; g.rotation.z = M.c + M.k * drv; } g.updateMatrixWorld(true); } });
    yield;
    // the smithy: forge and anvil, and the stores
    K.forge(-5.2, -3.9, { rot: 0.25, stone: rock, wood, iron }); yield;
    K.anvil(-3.9, -3.3, { rot: -0.4, wood, iron }); yield;
    for (const [kd, x, z, r] of [['cask', 6.2, -4.2, 0], ['cask', 6.7, -3.9, 1.4], ['crate', 9.6, -3.7, 0.3], ['sacks', 10.2, -4.3, 0.7], ['crate', -11.6, -3.6, -0.2], ['rubble', 12.8, -2.4, 0], ['heap', -13.4, -2.8, 0]])
    { if (K.clear(x, z, 0.5)) { if (kd === 'cask') K.furn('cask', x, z, { rot: r, scale: 0.42 }); else K.prop(kd, x, z, { rot: r, seed: (x * 17) | 0, blob: kd === 'crate' ? 0.28 : 0 }); } yield; }
    // broken rock heaped at the foot of the face, chunks of the face's own stone
    for (let i = 0; i < K.n(16); i++) {
      const x = -13 + R() * 27, z = ZB + 0.8 + R() * 1.3, r = 0.14 + R() * 0.32; if (!K.clear(x, z, r) || Math.abs(x - EX) < 1.6) continue;
      const g = new T.DodecahedronGeometry(r, 1), P = g.attributes.position, s = R() * 100;
      for (let k = 0; k < P.count; k++) { const px = P.getX(k), py = P.getY(k), pz = P.getZ(k), f = 0.75 + 0.5 * hash1(((px * 40) | 0) * 31 + ((py * 40) | 0) * 7 + ((pz * 40) | 0) + s); P.setXYZ(k, px * f, py * f * 0.6, pz * f); }
      g.computeVertexNormals(); const U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setXY(k, P.getX(k) + P.getZ(k) + x, P.getY(k) + z);
      K.add(new T.Mesh(g, rock), { at: [x, r * 0.25, z], rot: R() * 6, cast: true, merge: true });
    }
    yield;
    // lanterns standing along the track, the floor's grit, dust in the air
    K.furn('lamppost', -1.8, -3.7, { scale: 0.5 }); K.furn('lamppost', 5.4, -3.6, { scale: 0.5 }); K.furn('lamppost', 13.2, -3.4, { scale: 0.5 }); yield;
    K.light(-1.62, 0.95, -3.5, 0xffb060, 1.3, 6, 0.08); K.light(5.58, 0.95, -3.4, 0xffb060, 1.3, 6, 0.08); K.light(EX + 0.4, 3.0, -2.2, 0xffc080, 1.1, 5.5, 0.04);
    K.decals({ kind: 'ash', n: K.n(50), x0: -12, x1: 14, z0: ZB + 0.4, z1: 6, s: [0.6, 1.6], seed: 117 }); yield;
    K.motes({ n: K.n(180), x0: -7, x1: 8, z0: -4.5, z1: 1.5, y0: 0.2, y1: 5, col: 0xffd0a0, size: 0.026 });
    // the ore cart on the track (a model of its own: made from a picture, iron worn to rust, ore heaped in it)
    let cd = cart0.done ? cart0.value : null; if (!cart0.done) for (;;) { const r = cart.next(); if (r.done) { cd = r.value; break; } yield r.value; }
    if (cd) {
      const geo = K.modelGeo(cd), cm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, roughnessMap: iron.roughnessMap, metalnessMap: iron.metalnessMap, aoMap: iron.aoMap, normalMap: iron.normalMap || null, envMap: K.envTex(), envMapIntensity: 0.7 });
      if (cm.normalMap) cm.normalScale.set(0.6, 0.6);
      const me = new T.Mesh(geo, cm); me.name = 'idle:cart'; K.add(me, { at: [3.75, 0.075, -2.95], rot: 0.0, cast: true });
    }
  }
};

// ------------------------------------------------------------------ Depthcrawl AFK: the trades' work places
/* (added for Depthcrawl AFK) The places a trade is worked in: a region's diorama with the trade's station set by the battle line,
   where the hero stands (scene3d.js puts the hero at x 0 and the station's own props, an ore rock or the fishing spot, itself).
   afkSmithy  the mine's stope (its own forge glowing off to the left) with an anvil at the hero's side (smithing)
   afkCamp    the wood's clearing with a brazier burning at the hero's side (cooking) */
REGIONS.afkSmithy = {
  name: 'The Smithy',
  look: REGIONS.construct.look,
  build: function* (K) {
    yield* REGIONS.construct.build(K);
    const wood = yield* K.surface('wood', { rep: [1 / 0.42, 1 / 1.7], vc: true, ns: 0.7, metal: 0, tint: [0.78, 0.74, 0.7] });
    const iron = yield* K.surface('iron', { rep: [2.2, 2.2], vc: true, env: 1.2, metal: 0.85 });
    K.anvil(0.72, 0.18, { rot: -0.35, wood, iron, scale: 0.62 }); yield;
  }
};
REGIONS.afkCamp = {
  name: 'The Camp',
  look: REGIONS.beast.look,
  build: function* (K) {
    yield* REGIONS.beast.build(K);
    K.prop('brazier', 0.78, 0.12, { seed: 3, scale: 0.8, low: 0.42 }); yield;
  }
};
/* (added for Depthcrawl AFK, v2) the other trades' places, each a region's diorama with the trade's own pieces by the hero:
   afkGrove     the wood with a tall oak at the hero's side to fell, a felled trunk and a stump (woodcutting)
   afkHerbs     the wood with a thicket of low shrubs and tall flowering grass round the hero (herbalism)
   afkHunt      the wood's clearing, a hunting ground (skinning; scene3d.js lays the quarry down itself)
   afkWoodshop  the clearing with a trestle bench, a felled trunk and the crates of the shop (woodworking)
   afkTannery   the clearing with a drying rack, a bench and sacks of hides (leatherworking)
   afkLoom      the keep's yard with a long table, a stool and a candle (tailoring)
   afkStill     the dungeon's store room with a table of jars, casks and a brazier to boil over (alchemy)
   afkShrine    the temple below, a shrine between candelabra (enchanting)
   afkJeweller  the keep with a round table, a little anvil, a candle and a strongbox (jewelcrafting) */
function* afkWoodTools(K) {
  return {
    wood: yield* K.surface('wood', { rep: [1 / 0.42, 1 / 1.7], vc: true, ns: 0.7, metal: 0, tint: [0.78, 0.74, 0.7] }),
    iron: yield* K.surface('iron', { rep: [2.2, 2.2], vc: true, env: 1.2, metal: 0.85 })
  };
}
REGIONS.afkGrove = {
  name: 'The Grove', look: REGIONS.beast.look,
  build: function* (K) {
    yield* REGIONS.beast.build(K);
    K.add(K.trees([{ kind: 'oak', x: 1.05, z: -0.15, scale: 1.05, seed: 61 }], { tint: [0.8, 0.88, 0.72], bark: [0.86, 0.8, 0.72] }), { cast: true }); yield;
    const log = K.trees([{ kind: 'pine', x: 0, z: 0, scale: 0.55, seed: 62, leaves: false }], { bark: [0.8, 0.74, 0.66] });
    log.rotation.z = Math.PI / 2; K.add(log, { at: [-0.35, 0.09, -0.75], rot: 0.25, cast: true }); yield;
    K.add(K.trees([{ kind: 'oak', x: 0, z: 0, scale: 0.16, seed: 63, leaves: false }], { bark: [0.8, 0.74, 0.66] }), { at: [-1.2, -0.02, -0.4], cast: true }); yield;
  }
};
REGIONS.afkHerbs = {
  name: 'The Herb Garden', look: REGIONS.beast.look,
  build: function* (K) {
    yield* REGIONS.beast.build(K);
    const shrubs = [[0.85, -0.05, 0.3, 71], [1.25, 0.35, 0.24, 72], [0.55, -0.5, 0.26, 73], [1.6, -0.3, 0.32, 74], [-0.6, -0.55, 0.22, 75], [1.05, 0.75, 0.18, 76]]
      .map(s => ({ kind: 'oak', x: s[0], z: s[1], scale: s[2], seed: s[3] }));
    K.add(K.trees(shrubs, { tint: [0.95, 1.05, 0.7], bark: [0.7, 0.66, 0.58] }), { cast: true }); yield;
    K.grass({ x0: -0.4, x1: 2.2, z0: -1.0, z1: 1.0, n: Math.round(6000 * K.q.grass), h: [0.18, 0.42], w: [0.01, 0.018], lean: 0.25, tint: [1.15, 1.05, 0.7], sun: [0.2, 1, -0.6], sunCol: [1, 0.95, 0.6],
      dens: (x, z) => (Math.abs(x - 0) < 0.35 && Math.abs(z - 0.25) < 0.35) ? 0 : 1 });
    yield;
    K.prop('moss', 0.7, 0.45, { seed: 7, scale: 0.7 }); yield;
  }
};
REGIONS.afkHunt = {
  name: 'The Hunting Ground', look: REGIONS.beast.look,
  build: function* (K) {
    yield* REGIONS.beast.build(K);
    K.prop('sacks', -0.9, -0.5, { seed: 4, scale: 0.7 }); yield;
    K.prop('rack', 1.9, -0.8, { seed: 2, rot: -0.4, scale: 0.75 }); yield;
  }
};
REGIONS.afkWoodshop = {
  name: 'The Woodshop', look: REGIONS.beast.look,
  build: function* (K) {
    yield* REGIONS.beast.build(K);
    K.furn('ltable', 0.82, 0.05, { rot: -0.25, scale: 0.42 }); yield;
    const log = K.trees([{ kind: 'pine', x: 0, z: 0, scale: 0.5, seed: 64, leaves: false }], { bark: [0.8, 0.74, 0.66] });
    log.rotation.z = Math.PI / 2; K.add(log, { at: [-0.4, 0.08, -0.7], rot: 0.15, cast: true }); yield;
    K.prop('crate', 1.6, -0.55, { seed: 3, scale: 0.6 }); K.prop('crate', 1.95, -0.25, { seed: 5, rot: 0.5, scale: 0.5 }); yield;
  }
};
REGIONS.afkTannery = {
  name: 'The Tannery', look: REGIONS.beast.look,
  build: function* (K) {
    yield* REGIONS.beast.build(K);
    K.prop('rack', 1.05, -0.35, { seed: 2, rot: -0.3, scale: 0.8 }); yield;
    K.furn('ltable', 0.72, 0.25, { rot: -0.25, scale: 0.38 }); yield;
    K.prop('sacks', 1.75, 0.1, { seed: 6, scale: 0.65 }); K.prop('barrel', -0.85, -0.45, { seed: 2, scale: 0.6 }); yield;
    if (window.AFKBenchWork) yield* window.AFKBenchWork.place(K, 'leatherworking');
  }
};
REGIONS.afkLoom = {
  name: 'The Sewing Room', look: REGIONS.human.look,
  build: function* (K) {
    yield* REGIONS.human.build(K);
    K.furn('ltable', 0.8, 0.05, { rot: -0.25, scale: 0.42 }); yield;
    K.furn('stool', 0.35, -0.35, { scale: 0.45 }); K.furn('candle', 1.02, -0.05, { y: 0.39, scale: 0.4 }); yield;
    K.furn('cask', 1.75, -0.45, { scale: 0.42 }); yield;
    if (window.AFKBenchWork) yield* window.AFKBenchWork.place(K, 'tailoring');
  }
};
REGIONS.afkStill = {
  name: 'The Still Room', look: REGIONS.dungeon.look,
  build: function* (K) {
    yield* REGIONS.dungeon.build(K);
    K.furn('ltable', 0.82, 0.02, { rot: -0.25, scale: 0.42 }); yield;
    K.furn('vase', 1.02, 0.14, { y: 0.39, scale: 0.26 }); K.furn('vase', 1.0, -0.06, { y: 0.39, scale: 0.22 }); K.furn('books', 0.88, 0.16, { y: 0.39, scale: 0.3 }); yield;
    K.prop('brazier', 1.65, -0.35, { seed: 4, scale: 0.75 }); K.furn('cask', -0.8, -0.5, { scale: 0.42 }); yield;
  }
};
REGIONS.afkShrine = {
  name: 'The Shrine', look: REGIONS.cultist.look,
  build: function* (K) {
    yield* REGIONS.cultist.build(K);
    K.prop('shrine', 0.95, -0.1, { seed: 2, scale: 0.75 }); yield;
    K.furn('candelabra', 0.55, -0.55, { scale: 0.45 }); K.furn('candelabra', 1.5, -0.45, { scale: 0.45 }); yield;
  }
};
REGIONS.afkJeweller = {
  name: 'The Jeweller', look: REGIONS.human.look,
  build: function* (K) {
    yield* REGIONS.human.build(K);
    const t = yield* afkWoodTools(K);
    K.furn('rtable', 0.82, 0.05, { scale: 0.42 }); yield;
    K.furn('candle', 0.98, -0.05, { y: 0.36, scale: 0.35 }); K.furn('chest', 1.6, -0.45, { rot: -0.3, scale: 0.38 }); yield;
    K.anvil(-0.55, -0.45, { rot: 0.4, wood: t.wood, iron: t.iron, scale: 0.4 }); yield;
    if (window.AFKBenchWork) yield* window.AFKBenchWork.place(K, 'jewelcrafting');
  }
};
/* (Depthcrawl AFK, v2) zones that share a region get a place of their own: the region's diorama in the zone's tint, air and hazard.
   afk_<zone> = { base region, tint (stone, earth, bark), leaf (leaves, grass), look (fog) }; the hazard is the base region's. */
const AFK_ZONES = {
  saltmarrow: { base: 'swamp', name: 'Saltmarrow Coast', tint: [1.35, 1.22, 1.0], leaf: [1.15, 1.0, 0.68], look: { fog: 0x39424a, near: 6, far: 26 } },
  thornwild: { base: 'beast', name: 'Thornwild Deeps', tint: [0.72, 0.78, 0.7], leaf: [0.55, 0.72, 0.5], look: { fog: 0x050d08, near: 3, far: 15 } },
  necropolis: { base: 'desert', name: 'The Sun-Drowned Necropolis', tint: [0.74, 0.7, 0.66], look: { fog: 0x100a06, near: 3, far: 15 } },
  wyrmspine: { base: 'tundra', name: 'Wyrmspine Heights', tint: [0.66, 0.6, 0.55], look: { fog: 0x24211e, near: 5, far: 22 } },
  undervault: { base: 'construct', name: 'The Undervault', tint: [0.78, 0.86, 1.02], look: { fog: 0x070910, near: 3, far: 16 } },
  brinewrack: { base: 'sea', name: 'Brinewrack Reach', tint: [0.8, 0.9, 1.02], look: { fog: 0x061016, near: 3, far: 15 } },
  cinderthrone: { base: 'dungeon', name: 'The Cinder Throne', tint: [0.95, 0.6, 0.48], look: { fog: 0x1c0703, near: 3, far: 14 } },
  frostcrown: { base: 'tundra', name: 'The Frostcrown', tint: [1.55, 1.7, 1.95], look: { fog: 0x3a4a5e, near: 5, far: 22 } }
};
for (const id in AFK_ZONES) {
  const Z = AFK_ZONES[id], B = REGIONS[Z.base];
  REGIONS['afk_' + id] = { name: Z.name, look: Z.look, tint: Z.tint, leaf: Z.leaf || null, base: Z.base, build: B.build };
}

// ------------------------------------------------------------------ the hazards: each region's standing weather
/* Each region but the Dungeon has a standing hazard in the game (core.js); HAZARDS[key] lays its weather over the finished diorama
   with the kit's hazard pieces (K.drift, K.haze, K.shimmer, K.hzGlow, K.hzLight, K.hzPulse, K.hzAnim). They go into one group of
   their own, shown at the manager's setHazard level: 0 hides it, 1 the region's own look, more is denser (a later cycle). All of it
   moves in its shaders on one clock that stops while the manager is calm (setCalm: reduced motion). Particles: a fixed set per field
   (DEN times the level-1 count), each with its rank: those whose rank is under the level show, so the level never rebuilds a thing.
   Three programs serve every region (the particles, the haze, the shimmer), so no region's arrival compiles more than those. */
const DEN = 1.75;
// the particles: a unit-box position wrapped through the field's box as they drift, a gust that sweeps along x, sway, twinkle, a life
const HZ_PTS_VS = [
  'uniform float uT, uLv, uDen, uPx, uMax, uSize, uFront, uAlpha, uSwayF, uGust, uSpin, uTw, uTwK, uLife, uWin, uBlink, uGrow, uLean, uMode;',
  'uniform vec3 uB0, uBS, uVel, uSway, uEF, uCol, uCol2;',
  'attribute vec4 aR;',
  'varying vec4 vV; varying vec2 vRot; varying vec3 vC; varying float vD;',
  'void main(){',
  '  float on = step(aR.y * uDen, uLv), sp = 0.7 + 0.6 * aR.z, t = uT, ph = aR.x * 6.2832;',
  '  float gph = t * 0.31 - position.x * 2.0;',
  '  float gx = uGust * (t + 1.6 * sin(gph) + 0.7 * sin(gph * 2.3 + 1.0));',
  '  vec3 w = fract(position + (uVel * t * sp + vec3(gx * sp, 0.0, 0.0)) / uBS);',
  '  vec3 ef = max(uEF, vec3(0.0001));',
  '  vec3 e3 = mix(vec3(1.0), smoothstep(vec3(0.0), ef, w) * smoothstep(vec3(1.0), 1.0 - ef, w), step(vec3(0.0002), uEF));',
  '  float tt = t * uSwayF * sp;',
  '  vec3 p = uB0 + w * uBS + uSway * vec3(sin(tt * 1.3 + ph), sin(tt * 0.9 + ph * 1.7), cos(tt * 1.1 + ph * 0.6));',
  '  p.x += uLean * w.y * uBS.y;',
  '  float life = fract(t * uLife * sp + aR.x);',
  '  float a = uAlpha * e3.x * e3.y * e3.z;',
  '  if (uLife > 0.0 && uMode < 1.5) a *= smoothstep(0.0, 0.06, life) * smoothstep(uWin, uWin * 0.86, life);',
  '  if (uBlink > 0.0) a *= 1.0 - uBlink * step(0.955, fract(t * 0.3 * sp + aR.w * 7.0));',
  '  if (uTwK > 0.0) a *= 1.0 - uTwK + uTwK * pow(0.5 + 0.5 * sin(t * uTw * sp + ph * 7.0), 2.0);',
  '  float fr = smoothstep(0.35, 1.3, p.z) * (1.0 - smoothstep(4.5, 6.5, abs(p.x - 0.5)));',
  '  a *= mix(1.0, uFront, fr);',
  '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
  '  float s = uSize * (0.55 + 0.9 * aR.z) * (1.0 + uGrow * w.y) * uPx / max(0.1, -mv.z);',
  '  a *= smoothstep(0.8, 2.2, -mv.z) * min(1.0, s / 1.5);',
  '  gl_PointSize = on * clamp(s, 1.5, uMax);',
  '  float ang = aR.w * 6.2832 + t * uSpin * (aR.z - 0.5) * 2.0;',
  '  vRot = vec2(cos(ang), sin(ang));',
  '  vV = vec4(a * on, life, floor(aR.w * 3.999), sin(t * uSpin * 1.3 * sp + ph));',
  '  vC = mix(uCol, uCol2, aR.w); vD = -mv.z;',
  '  gl_Position = projectionMatrix * mv;',
  '}'].join('\n');
const HZ_PTS_FS = [
  'uniform sampler2D uMap; uniform float uMode, uAdd, uAtlas, uFlip, uSq; uniform vec3 fogColor; uniform float fogNear, fogFar;',
  'varying vec4 vV; varying vec2 vRot; varying vec3 vC; varying float vD;',
  'void main(){',
  '  vec2 c = gl_PointCoord - 0.5; c.y = -c.y; float m; vec3 col = vC;',
  '  if (uMode > 1.5) {',
  // (a bubble: it swells on the surface, then pops in a spreading ring; the circle laid flat by uSq)
  '    float r = length(c * vec2(1.0, uSq)) * 2.0, l = vV.y;',
  '    if (l < 0.78) { float br = 0.07 + 0.1 * l / 0.78; m = (smoothstep(br, br * 0.4, r) * 0.35 + smoothstep(0.035, 0.0, abs(r - br)) * 0.8) * smoothstep(0.0, 0.2, l); }',
  '    else { float k = (l - 0.78) / 0.22, rr = 0.17 + 0.8 * k; m = smoothstep(0.05, 0.0, abs(r - rr)) * (1.0 - k) * (1.0 - k) * 1.4; }',
  '  } else {',
  '    if (uMode > 0.5) { c = mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * c; if (uFlip > 0.5) c.x /= max(0.18, abs(vV.w)); }',
  '    vec2 uv = c + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;',
  '    if (uAtlas > 0.5) uv = uv * 0.5 + vec2(mod(vV.z, 2.0), floor(vV.z * 0.5)) * 0.5;',
  '    vec4 tx = texture2D(uMap, uv); m = tx.a; col *= tx.rgb;',
  '  }',
  '  float A = vV.x * m; if (A < 0.003) discard;',
  '  float f = smoothstep(fogNear, fogFar, vD);',
  '  gl_FragColor = uAdd > 0.5 ? vec4(col * (1.0 - f), A) : vec4(mix(col, fogColor, f), A);',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}'].join('\n');
// the haze: a sheet (lying at a height, or standing upright) of two layers of tiling noise drifting across each other, the second
// warped by the first (curling), faint in the battle's lane and in front of it, its edges and the camera's near air clear
const HZ_HAZE_VS = 'varying vec3 vP; varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vec4 mv = viewMatrix * wp; vD = -mv.z; gl_Position = projectionMatrix * mv; }';
const HZ_HAZE_FS = [
  'uniform sampler2D uMap; uniform vec3 uCol, uCol2, fogColor, uEdge; uniform vec2 uV1, uV2, uSc;',
  'uniform float fogNear, fogFar, uT, uLv, uOp, uAdd, uWarp, uPulse, uPulseF, uLane, uFront, uVert, uLo, uHi;',
  'varying vec3 vP; varying vec2 vUv; varying float vD;',
  'void main(){',
  '  vec2 p = (uVert > 0.5 ? vP.xy : vP.xz) * uSc;',
  '  float n1 = texture2D(uMap, p + uV1 * uT).r;',
  '  float n2 = texture2D(uMap, p * 2.13 + vec2(0.37, 0.71) + uV2 * uT + (n1 - 0.5) * uWarp).r;',
  '  float d = smoothstep(uLo, uHi, n1 * 0.55 + n2 * 0.45);',
  '  float e = smoothstep(0.0, uEdge.x, vUv.x) * smoothstep(1.0, 1.0 - uEdge.x, vUv.x) * smoothstep(0.0, max(uEdge.y, 0.001), vUv.y) * smoothstep(1.0, 1.0 - max(uEdge.z, 0.001), vUv.y);',
  '  float dx = max(max(-2.3 - vP.x, vP.x - 3.2), 0.0), dz = max(max(-1.8 - vP.z, vP.z - 0.9), 0.0);',
  '  float inL = 1.0 - smoothstep(0.0, 0.9, length(vec2(dx, dz)));',
  '  float fr = smoothstep(0.9, 1.8, vP.z) * (1.0 - smoothstep(4.5, 6.5, abs(vP.x - 0.5)));',
  '  float lv = uLv <= 1.0 ? uLv : min(1.7, 1.0 + (uLv - 1.0) * 0.45);',
  '  float a = d * e * uOp * lv * mix(1.0, uLane, inL) * mix(1.0, uFront, fr) * (1.0 + uPulse * sin(uT * uPulseF + vP.x * 0.35));',
  '  a *= smoothstep(0.6, 2.4, vD); if (a < 0.002) discard;',
  '  vec3 col = mix(uCol2, uCol, n2);',
  '  float f = smoothstep(fogNear, fogFar, vD);',
  '  gl_FragColor = uAdd > 0.5 ? vec4(col * (1.0 - f), a) : vec4(mix(col, fogColor, f), a);',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}'].join('\n');
// the heat shimmer: the picture behind a standing sheet, copied as it is drawn, read back wavering (rising noise), most near the floor
const HZ_SHIM_FS = [
  'uniform sampler2D uFB, uMap; uniform vec2 uRes; uniform float uT, uLv, uK, uY0;',
  'varying vec3 vP; varying vec2 vUv; varying float vD;',
  'void main(){',
  '  float lv = min(uLv, 1.6), k = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * lv;',
  '  if (k < 0.01) discard;',
  '  float n1 = texture2D(uMap, vP.xy * vec2(0.55, 0.3) + vec2(0.013 * uT, -0.16 * uT)).r, n2 = texture2D(uMap, vP.xy * vec2(1.3, 0.7) + vec2(-0.02 * uT, -0.34 * uT)).r;',
  '  vec2 off = vec2(n1 - 0.5, n2 - 0.5) * uK * k * (6.0 / max(4.0, vD));',
  '  vec3 col = texture2D(uFB, (gl_FragCoord.xy - vec2(0.0, uY0)) / uRes + off).rgb;',
  '  gl_FragColor = vec4(col * (1.0 + 0.04 * k), smoothstep(0.01, 0.2, k));',
  '}'].join('\n');
// their pictures, drawn once a page (each diorama makes its textures from them and frees them with it)
const HZC = {};
function hzCanvas(kind) {
  if (HZC[kind]) return HZC[kind];
  const R = rng(kind.length * 977 + kind.charCodeAt(0));
  let c;
  const rad = (x, cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); for (const [o, s] of stops) g.addColorStop(o, s); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
  if (kind === 'noise') {
    // (soft tiling noise for the haze, billowed a little: its smooth middle tones are the cloud)
    const N = 128, n1 = gnoise(977), n2 = gnoise(983); c = canvas(N, N); const x = c.getContext('2d'), im = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, v = (j + 0.5) / N, f = fbmT(n1, u, v, 4, 4) * 0.7 + (1 - Math.abs(fbmT(n2, u, v, 3, 3))) * 0.45 - 0.2, k = Math.max(0, Math.min(255, (0.5 + 0.5 * f) * 255)), q = (j * N + i) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = k; im.data[q + 3] = 255; }
    x.putImageData(im, 0, 0);
  } else if (kind === 'leaf' || kind === 'glyph') {
    c = canvas(128, 128); const x = c.getContext('2d');
    for (let q = 0; q < 4; q++) {
      const cx = (q & 1) * 64 + 32, cy = (q >> 1) * 64 + 32;
      if (kind === 'leaf') {
        // (fallen leaves: an oak's lobes, a long ovate, a yellowed one, a dark green; the midrib and a darker edge)
        const cols = ['rgb(150,92,38)', 'rgb(112,74,34)', 'rgb(176,136,52)', 'rgb(86,98,42)'], L = 26 - (q & 1) * 3, W = q === 1 ? 7 : 11;
        x.save(); x.translate(cx, cy); x.rotate(0.5);
        x.beginPath(); x.moveTo(0, -L);
        if (q === 0) { for (let k = 0; k <= 10; k++) { const t = k / 10, yy = -L + t * 2 * L, ww = W * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.cos(t * 28)); x.lineTo(ww, yy); } for (let k = 10; k >= 0; k--) { const t = k / 10, yy = -L + t * 2 * L, ww = W * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.cos(t * 28 + 1)); x.lineTo(-ww, yy); } }
        else { x.bezierCurveTo(W * 1.4, -L * 0.4, W * 1.1, L * 0.6, 0, L); x.bezierCurveTo(-W * 1.1, L * 0.6, -W * 1.4, -L * 0.4, 0, -L); }
        x.closePath(); x.fillStyle = cols[q]; x.fill(); x.lineWidth = 1.6; x.strokeStyle = 'rgba(40,26,12,0.55)'; x.stroke();
        x.strokeStyle = 'rgba(60,40,18,0.7)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -L + 2); x.lineTo(0, L + 4); x.stroke();
        x.lineWidth = 0.7; for (let k = -3; k <= 3; k++) { if (!k) continue; const yy = k * L * 0.24; x.beginPath(); x.moveTo(0, yy); x.lineTo(Math.sign(k) * W * 0.8, yy - L * 0.18); x.moveTo(0, yy); x.lineTo(-Math.sign(k) * W * 0.8, yy - L * 0.18); x.stroke(); }
        x.restore();
      } else {
        // (the curse's glyphs: runes of the cult's own, burning)
        x.save(); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.shadowColor = 'rgba(255,255,255,0.9)'; x.shadowBlur = 7;
        for (let p = 0; p < 2; p++) { x.lineWidth = p ? 2.2 : 4; x.globalAlpha = p ? 1 : 0.5; const R2 = rng(91 + q * 7); drawRune(x, cx, cy, 36, R2); }
        x.restore();
      }
    }
  } else {
    c = canvas(64, 64); const x = c.getContext('2d');
    if (kind === 'dot') rad(x, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    else if (kind === 'puff') {
      for (let i = 0; i < 14; i++) { const a = R() * 6.28, d = R() * 12, r = 9 + R() * 12; rad(x, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d, r, [[0, 'rgba(255,255,255,0.32)'], [1, 'rgba(255,255,255,0)']]); }
      x.globalCompositeOperation = 'destination-in'; rad(x, 32, 32, 32, [[0, 'rgba(0,0,0,1)'], [0.55, 'rgba(0,0,0,0.8)'], [1, 'rgba(0,0,0,0)']]);
    } else if (kind === 'streak' || kind === 'drop') {
      x.translate(32, 32); x.scale(kind === 'drop' ? 0.12 : 1, kind === 'drop' ? 1 : 0.13); rad(x, 0, 0, 31, [[0, 'rgba(255,255,255,0.95)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
    } else if (kind === 'wisp') {
      // (a soul: a bright heart, a tail streaming up from it)
      x.save(); x.translate(32, 40); x.scale(0.42, 1); rad(x, 0, 0, 22, [[0, 'rgba(255,255,255,0.95)'], [0.35, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]); x.restore();
      x.save(); x.translate(32, 22); x.scale(0.22, 1); rad(x, 0, 0, 22, [[0, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]); x.restore();
    } else if (kind === 'eyes') {
      for (const ex of [22, 42]) { rad(x, ex, 32, 12, [[0, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]); x.save(); x.translate(ex, 32); x.scale(1, 0.62); rad(x, 0, 0, 5.5, [[0, 'rgba(255,255,255,1)'], [0.6, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]); x.restore(); }
    } else if (kind === 'bubble') {
      x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 24, 0, 6.2832); x.stroke();
      rad(x, 32, 32, 24, [[0, 'rgba(255,255,255,0.05)'], [0.8, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]); rad(x, 24, 23, 7, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    } else rad(x, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);   // (a hot blob of glow: the furnace's light on the floor)
  }
  return (HZC[kind] = c);
}
// the war drums' beat: two strokes every 2.4 s, each a jolt that dies away (0..1)
const drumBeat = (t) => { const p = ((t % 2.4) + 2.4) % 2.4; return Math.exp(-p * 7) + (p > 0.42 ? 0.8 * Math.exp(-(p - 0.42) * 7) : 0); };
const HAZARDS = {
  // Savage: the wood is restless - leaves torn down from the crowns tumbling through the light, eyes watching from the dark under the
  // trees, blinking and gone, fireflies that never settle
  beast: function* (K) {
    K.drift({ n: 80, box: [-6.5, 0, -5, 7.5, 5, 2.5], vel: [0.3, -0.45, 0.05], gust: 0.4, sway: [0.45, 0.12, 0.3], swayF: 1.0, size: 0.13, map: 'leaf', spin: 2.2, flip: true,
      col: 0xffffff, col2: 0xe0e8c8, k: 2.4, alpha: 1, front: 0.35 });
    yield;
    K.drift({ n: 12, box: [-6.5, 0.45, -4.7, 7.5, 1.4, -3.9], sway: [0.03, 0.015, 0], swayF: 0.3, size: 0.22, map: 'eyes', col: 0xffb030, col2: 0xd8ff50, k: 1.6, add: true, alpha: 1,
      life: 0.075, win: 0.5, blink: 1, ef: [0, 0, 0] });
    K.drift({ n: 45, box: [-6.5, 0.2, -4.8, 7.5, 2.6, 0.6], sway: [0.7, 0.35, 0.5], swayF: 0.35, size: 0.055, col: 0xd8ff70, col2: 0xffe070, k: 1.5, add: true, alpha: 1, tw: 1.6, twK: 0.75, front: 0.3 });
  },
  // Miasma: sickly green fog rolling over the black water and creeping onto the bank, bubbles swelling and popping on the water,
  // spores of it lifting off, a sick glow breathing under it
  swamp: function* (K) {
    const lo = K.q.density < 0.6, WY = -0.07;
    K.haze({ x0: -22, x1: 24, z0: -16, z1: 3.5, y: 0.2, col: 0xb0cc58, col2: 0x506a28, opacity: 0.5, sc: [0.07, 0.11], v1: [0.006, 0.002], v2: [-0.009, 0.004], warp: 0.35, lane: 0.3, front: 0.25, edge: [0.1, 0.1, 0.2] });
    if (!lo) K.haze({ x0: -22, x1: 24, z0: -18, z1: -2.2, y: 0.55, col: 0xa0bc50, col2: 0x48602a, opacity: 0.32, sc: [0.05, 0.08], v1: [-0.007, 0.003], v2: [0.008, -0.002], warp: 0.4, lane: 0.5, edge: [0.1, 0.2, 0.2] });
    K.haze({ x0: -24, x1: 26, y0: 0, y1: 3.4, z: -6.5, col: 0x98b848, col2: 0x3a5020, opacity: 0.34, vert: true, sc: [0.09, 0.16], v1: [0.008, 0.004], v2: [-0.006, 0.01], warp: 0.4, edge: [0.08, 0.02, 0.6] });
    yield;
    K.drift({ n: 30, box: [-7, WY + 0.005, -9, 8, WY + 0.006, -2.8], map: 'ring', life: 0.2, size: 0.4, sq: 2.6, col: 0xe0f8c0, k: 1.4, alpha: 0.9, add: true, ef: [0.04, 0, 0.04] });
    K.drift({ n: 110, box: [-6.5, 0, -8, 7.5, 1.8, 0.5], vel: [0.04, 0.12, 0], sway: [0.3, 0.1, 0.3], swayF: 0.4, size: 0.05, col: 0xc8f078, col2: 0x88d040, k: 1.4, add: true, alpha: 0.9, tw: 1.3, twK: 0.5, ef: [0.07, 0.3, 0.07] });
    K.hzLight(1.2, 0.5, -4.6, 0x9ad050, 1.1, 7, (t) => 0.55 + 0.45 * Math.sin(t * 0.6) ** 2);
  },
  // Undying: pale souls rising out of the graves, swaying and thinning as they climb; the ground fog thick in the rows
  undead: function* (K) {
    K.haze({ x0: -22, x1: 24, z0: -14, z1: 4, y: 0.1, col: 0xc8d2f0, col2: 0x6a7498, opacity: 0.45, sc: [0.08, 0.12], v1: [0.008, 0.003], v2: [-0.006, 0.005], warp: 0.4, lane: 0.4, front: 0.3 });
    if (K.q.density >= 0.6) K.haze({ x0: -22, x1: 24, z0: -14, z1: -1.8, y: 0.32, col: 0xb8c4e8, col2: 0x5a6488, opacity: 0.28, sc: [0.06, 0.09], v1: [-0.006, 0.004], v2: [0.007, -0.003], warp: 0.5, lane: 0.6 });
    yield;
    K.drift({ n: 26, box: [-7, 0.05, -4.4, 8, 3.0, -2.1], vel: [0, 0.3, 0], sway: [0.18, 0, 0.12], swayF: 0.8, size: 0.55, map: 'wisp', col: 0xc8daff, col2: 0x98e8dc, k: 1.3, add: true, alpha: 0.9, ef: [0.05, 0.4, 0.05], tw: 1.1, twK: 0.3 });
    for (const [x0, x1] of [[-6, -3.2], [4.4, 7.5]]) K.drift({ n: 5, box: [x0, 0.05, -1.4, x1, 2.4, 1.4], vel: [0, 0.26, 0], sway: [0.16, 0, 0.1], swayF: 0.8, size: 0.34, map: 'wisp', col: 0xd8e6ff, col2: 0xa8f0e4, k: 1.4, add: true, alpha: 0.7, ef: [0.05, 0.4, 0.05], front: 0.5 });
    K.drift({ n: 70, box: [-6.5, 0.1, -5, 7.5, 3.5, 1.5], vel: [0.02, 0.1, 0], sway: [0.25, 0.15, 0.25], swayF: 0.35, size: 0.035, col: 0xc8d8ff, k: 1.3, add: true, alpha: 0.8, tw: 1.2, twK: 0.5 });
  },
  // Scorching: the air over the sand wavers with heat; the wind drives sand through the hall in streaks, thicker in its gusts, and
  // snakes ribbons of it over the floor; a veil of blown dust before the far wall; a hot glare breathes over the dunes
  desert: function* (K) {
    if (K.q.density >= 1) K.shimmer({ quads: [[-7, 8, 0, 1.7, -2.3], [-8, 9, 0, 2.4, -4.2]], k: 0.014 });
    K.haze({ x0: -16, x1: 18, z0: -5.2, z1: 4, y: 0.03, col: 0xfff0d0, col2: 0xc8a070, opacity: 0.5, sc: [0.1, 0.45], v1: [-0.22, 0.01], v2: [-0.36, -0.02], warp: 0.25, lane: 0.5, front: 0.4, edge: [0.1, 0.12, 0.08] });
    K.haze({ x0: -18, x1: 20, y0: 0, y1: 2.6, z: -2.6, col: 0xf0d4a0, col2: 0xb08c60, opacity: 0.45, vert: true, sc: [0.12, 0.22], v1: [-0.3, 0.02], v2: [-0.45, 0.04], warp: 0.4, edge: [0.08, 0.02, 0.55], lo: 0.3, hi: 0.8 });
    K.haze({ x0: -18, x1: 20, y0: 0, y1: 3, z: -4.9, col: 0xffa040, col2: 0xff7020, opacity: 0.14, add: true, vert: true, sc: [0.08, 0.2], v1: [0.01, -0.05], v2: [-0.01, -0.08], warp: 0.3, pulse: 0.3, pulseF: 0.5, edge: [0.1, 0.05, 0.7] });
    yield;
    K.drift({ n: 320, box: [-7, 0.02, -4.8, 8.5, 1.6, 2.5], vel: [2.6, 0, 0.15], gust: 1.6, sway: [0, 0.08, 0.1], swayF: 1.5, size: 0.28, map: 'streak', col: 0xfff0d0, col2: 0xe0c090, k: 1.2, alpha: 0.85, front: 0.25, ef: [0.12, 0.25, 0.08] });
    K.drift({ n: 120, box: [-7, 0.4, -5, 8.5, 3.5, 2], vel: [1.2, 0.05, 0], gust: 0.8, sway: [0.2, 0.25, 0.2], swayF: 0.6, size: 0.05, col: 0xf8dca8, alpha: 0.6, front: 0.3 });
  },
  // Bitter Cold: a blizzard in the cavern - flakes driven across it, gusting; snow streaming through the air and over the floor; a frost
  // haze hanging before the ice and breathing like the cold's own breath
  tundra: function* (K) {
    K.haze({ x0: -16, x1: 18, z0: -6, z1: 4, y: 0.06, col: 0xf0f6ff, col2: 0xa8c0dc, opacity: 0.4, sc: [0.1, 0.35], v1: [-0.2, 0.01], v2: [-0.32, -0.03], warp: 0.3, lane: 0.5, front: 0.35 });
    K.haze({ x0: -18, x1: 20, y0: 0, y1: 3.2, z: -3.0, col: 0xe8f2ff, col2: 0x9cb8d8, opacity: 0.26, vert: true, sc: [0.12, 0.25], v1: [-0.12, 0.01], v2: [-0.2, 0.02], warp: 0.5, pulse: 0.4, pulseF: 0.45, edge: [0.1, 0.05, 0.55] });
    yield;
    K.drift({ n: 900, box: [-7, 0, -5, 8.5, 5, 3], vel: [1.0, -0.6, 0.05], gust: 1.4, sway: [0.25, 0.15, 0.25], swayF: 1.1, size: 0.042, col: 0xffffff, col2: 0xe0ecff, k: 1.2, alpha: 0.95, front: 0.35 });
    K.drift({ n: 70, box: [-5, 0, -2, 6.5, 3.5, 2.8], vel: [1.3, -0.7, 0], gust: 1.6, sway: [0.3, 0.2, 0.3], swayF: 0.9, size: 0.08, col: 0xffffff, alpha: 0.6, front: 0.25 });
    K.drift({ n: 140, box: [-7.5, 0.02, -5, 8.5, 2.6, 2.5], vel: [2.4, -0.15, 0], gust: 2.2, size: 0.2, map: 'streak', col: 0xf4f8ff, alpha: 0.55, front: 0.25, ef: [0.12, 0.2, 0.08] });
  },
  // Crushing Deep: the weight of the sea - a heavy blue-green murk hanging in the hall, drips from the vault and the rings they
  // leave, bubbles wobbling up, silt drifting, a light from far above wavering through it all
  sea: function* (K) {
    const WY = 0.05;
    K.haze({ x0: -18, x1: 20, y0: -0.2, y1: 7, z: -3.6, col: 0x2a8078, col2: 0x0c3a40, opacity: 0.45, vert: true, sc: [0.07, 0.1], v1: [0.01, 0.006], v2: [-0.012, 0.009], warp: 0.4, edge: [0.08, 0.0, 0.3], lo: 0.15, hi: 0.8 });
    K.haze({ x0: -16, x1: 18, y0: -0.2, y1: 5, z: -2.05, col: 0x2a8078, col2: 0x0c3a40, opacity: 0.22, vert: true, sc: [0.1, 0.12], v1: [-0.012, 0.008], v2: [0.01, 0.012], warp: 0.5, edge: [0.08, 0.0, 0.4] });
    yield;
    K.drift({ n: 24, box: [-6.5, WY, -4.4, 7.5, 6, -1.9], vel: [0, -4.2, 0], size: 0.1, map: 'drop', col: 0xdff8ff, k: 1.4, alpha: 0.9, add: true, ef: [0.02, 0.04, 0.02] });
    K.drift({ n: 30, box: [-6.5, WY + 0.01, -4.4, 7.5, WY + 0.011, 1.2], map: 'ring', life: 0.55, size: 0.4, sq: 2.8, col: 0xcff4ff, k: 1.3, alpha: 0.8, add: true, ef: [0.04, 0, 0.04], front: 0.4 });
    K.drift({ n: 55, box: [-6, 0.05, -4.5, 7, 4, 1.0], vel: [0.02, 0.3, 0], sway: [0.12, 0, 0.12], swayF: 1.6, size: 0.04, map: 'bubble', col: 0xcff8ff, alpha: 0.75, add: true, ef: [0.05, 0.2, 0.05] });
    K.drift({ n: 110, box: [-6.5, 0.1, -4.6, 7.5, 4.5, 2], vel: [0.03, 0.02, 0], sway: [0.3, 0.2, 0.3], swayF: 0.25, size: 0.032, col: 0xafe8d8, alpha: 0.7, add: true });
    K.hzLight(0.5, 3.4, -2.2, 0x5ad8c8, 1.6, 10, (t, p) => { p.L.position.set(0.5 + Math.sin(t * 0.21) * 4.5, 3.4 + Math.sin(t * 0.37) * 0.5, -2.2 + Math.sin(t * 0.17) * 1.2); return 0.72 + 0.28 * Math.sin(t * 1.3) * Math.sin(t * 0.7); });
  },
  // Drilled Ranks: the garrison drums - the king's banners tugged by the wind, smoke streaming off the torches and braziers, dust shaken
  // down from the battlements and off the flagstones at every beat, the dust of a host drawn up beyond the walls
  human: function* (K) {
    const ZW = -4.8, HW = 4.2, bg = K.ref.banner;
    if (bg) {
      // (the banners share one cloth: its rows swing from the pole, the further from it the more, in waves blown along it)
      const P = bg.attributes.position, Nn = bg.attributes.normal, X = new Float32Array(P.count), Y = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { X[i] = P.getX(i); Y[i] = P.getY(i); }
      let last = -1, lastLv = -1;
      K.hzAnim((t, dt, lv) => {
        if (t === last && lv === lastLv) return; last = t; lastLv = lv;
        const g = Math.min(lv, 1.6) * (0.55 + 0.45 * Math.sin(t * 0.45) * Math.sin(t * 0.17 + 1)), pa = P.array, na = Nn.array;
        for (let i = 0; i < P.count; i++) {
          const x = X[i], d = 0.75 - Y[i], ph = d * 3.4 - t * 2.6 + x * 4.5, A = 0.03 + 0.08 * g, sw = 0.07 * g * Math.sin(t * 0.9);
          const z = A * d * Math.sin(ph) + sw * d, dzx = A * d * Math.cos(ph) * 4.5, dzy = -(A * Math.sin(ph) + A * d * Math.cos(ph) * 3.4 + sw), l = Math.hypot(dzx, dzy, 1);
          pa[i * 3 + 2] = z; na[i * 3] = -dzx / l; na[i * 3 + 1] = -dzy / l; na[i * 3 + 2] = 1 / l;
        }
        P.needsUpdate = true; Nn.needsUpdate = true;
      });
    }
    for (const f of K.fires()) K.drift({ n: 16, box: [f[0] - 0.05, f[1] + 0.05, f[2] - 0.05, f[0] + 0.05, f[1] + 2.0, f[2] + 0.05], vel: [0, 0.36, 0], sway: [0.08, 0, 0.06], swayF: 0.7, size: 0.36, grow: 2.4, lean: 0.5, map: 'puff', col: 0x3a383e, col2: 0x242228, alpha: 0.9, ef: [0, 0.22, 0], front: 0.5 });
    yield;
    const gh = K.haze({ x0: -16, x1: 18, z0: ZW, z1: 4, y: 0.05, col: 0xd0c6ae, col2: 0x8a8270, opacity: 0.3, sc: [0.12, 0.2], v1: [0.05, 0.01], v2: [0.08, -0.01], warp: 0.4, lane: 0.5, front: 0.35, edge: [0.1, 0.12, 0.05] });
    const far = K.haze({ x0: -30, x1: 32, y0: 0, y1: 6.5, z: -12, col: 0x9a90a0, col2: 0x4a4658, opacity: 0.32, vert: true, sc: [0.05, 0.1], v1: [0.02, -0.012], v2: [0.03, -0.02], warp: 0.4, edge: [0.08, 0.0, 0.5] });
    const dm = K.drift({ n: 70, box: [-6.5, 0.05, ZW + 0.05, 7.5, HW, ZW + 1.0], vel: [0.05, -0.9, 0.05], sway: [0.1, 0, 0.05], swayF: 1, size: 0.04, col: 0xd0c8b0, alpha: 0.7 });
    const kick = K.drift({ n: 70, box: [-6, 0.02, ZW + 0.2, 7.5, 0.7, 2.5], vel: [0.15, 0.05, 0], sway: [0.2, 0.1, 0.2], swayF: 0.6, size: 0.24, map: 'puff', col: 0xa89c84, col2: 0x8a806c, alpha: 0.8 });
    K.hzAnim((t) => { const d = drumBeat(t); if (gh) gh.uniforms.uOp.value = (0.2 + 0.45 * d) * 1.5; if (far) far.uniforms.uOp.value = (0.26 + 0.14 * d) * 1.5; if (dm) dm.uniforms.uAlpha.value = 0.25 + 0.75 * d; if (kick) kick.uniforms.uAlpha.value = 0.12 + 0.88 * d; });
  },
  // Curse: violet smoke curling along the floor out of the stair's dark, rising thin at the back; the curse's glyphs lifting off the
  // floor like embers and burning out
  cultist: function* (K) {
    K.haze({ x0: -18, x1: 20, z0: -5, z1: 4, y: 0.05, col: 0x8a5cc8, col2: 0x2c1448, opacity: 0.5, sc: [0.17, 0.17], v1: [0.015, 0.03], v2: [-0.03, 0.02], warp: 1.1, lane: 0.4, front: 0.3 });
    if (K.q.density >= 0.6) K.haze({ x0: -18, x1: 20, z0: -5, z1: 1, y: 0.22, col: 0x7a4cb8, col2: 0x24103c, opacity: 0.3, sc: [0.12, 0.14], v1: [-0.02, 0.025], v2: [0.025, -0.015], warp: 1.3, lane: 0.5 });
    K.haze({ x0: -18, x1: 20, y0: 0, y1: 2.6, z: -4.6, col: 0x6a3ca8, col2: 0x200c34, opacity: 0.3, vert: true, sc: [0.12, 0.2], v1: [0.01, -0.06], v2: [-0.01, -0.09], warp: 0.9, edge: [0.1, 0.05, 0.75] });
    yield;
    K.drift({ n: 34, box: [-6.5, 0.1, -4.6, 7.5, 3.5, 0.6], vel: [0.02, 0.22, 0], sway: [0.25, 0.05, 0.2], swayF: 0.5, size: 0.16, map: 'glyph', spin: 0.4, col: 0x8a3cff, col2: 0x4ec828, k: 1, add: true, alpha: 1, tw: 2.5, twK: 0.4, ef: [0.08, 0.3, 0.08], front: 0.25 });
    K.drift({ n: 80, box: [-6.5, 0, -4.8, 7.5, 2.5, 1], vel: [0.03, 0.18, 0], sway: [0.3, 0.1, 0.3], swayF: 0.6, size: 0.035, col: 0xb070ff, k: 1.2, add: true, alpha: 0.9, tw: 3, twK: 0.5, ef: [0.07, 0.3, 0.07] });
  },
  // Furnace Heat: the forge's furnace roaring - its glow pulsing over the floor and the rock on the left, sparks and embers rising
  // and drifting off, smoke rolling up the face and from the chimney
  construct: function* (K) {
    const FX = -5.2, FZ = -3.9, beat = (t) => 0.5 + 0.5 * (0.6 * Math.sin(t * 1.7) + 0.4 * Math.sin(t * 0.63 + 1)) ** 2 + 0.12 * Math.sin(t * 7.3) * Math.sin(t * 3.1);
    K.hzGlow({ x: -4.0, z: -3.0, w: 7.5, d: 4.4, y: 0.014, col: 0xff6a20, opacity: 0.75, pulse: beat });
    K.hzGlow({ x: -4.6, y: 1.3, z: -3.9, w: 6, d: 4, upright: true, col: 0xff7a30, opacity: 0.5, pulse: beat, order: 5 });
    if (K.forgeLight()) K.hzPulse(K.forgeLight(), (t) => 0.55 + 0.9 * beat(t));
    yield;
    K.drift({ n: 160, box: [-6.5, 0.3, -4.6, -0.5, 4.5, -1.9], vel: [0.12, 0.75, 0], sway: [0.25, 0.1, 0.2], swayF: 1.4, size: 0.05, col: 0xffc060, col2: 0xff6a18, k: 1.6, add: true, alpha: 1.0, tw: 9, twK: 0.5, ef: [0.15, 0.35, 0.15], lean: 0.25 });
    K.drift({ n: 60, box: [-6.5, 0, -4.6, 7.5, 4.5, 1.5], vel: [0.2, 0.45, 0], sway: [0.3, 0.15, 0.3], swayF: 1.0, size: 0.035, col: 0xffb050, col2: 0xff7a28, k: 1.4, add: true, alpha: 0.85, tw: 7, twK: 0.5, ef: [0.07, 0.3, 0.07] });
    K.drift({ n: 24, box: [FX - 0.12, 1.35, FZ - 0.12, FX + 0.12, 6.5, FZ + 0.12], vel: [0, 0.38, 0], sway: [0.1, 0, 0.08], swayF: 0.6, size: 0.5, grow: 2.5, lean: 0.35, map: 'puff', col: 0x4a423a, col2: 0x2a2620, alpha: 0.55, ef: [0, 0.35, 0] });
    K.haze({ x0: -20, x1: 22, y0: 0.5, y1: 8, z: -4.25, col: 0x5a5048, col2: 0x1a1410, opacity: 0.45, vert: true, sc: [0.09, 0.12], v1: [0.01, -0.05], v2: [0.02, -0.08], warp: 0.5, edge: [0.1, 0.35, 0.2] });
  }
};

// (Depthcrawl AFK) a zone's own place keeps its base region's weather (the trades' places have none, as before)
for (const id in AFK_ZONES) HAZARDS['afk_' + id] = HAZARDS[AFK_ZONES[id].base];

// ------------------------------------------------------------------ the manager
function create(o) {
  const T = window.THREE, D3 = window.DC3D;
  if (!T || !D3 || !D3.scenery) return null;
  o = o || {};
  const S = D3.scenery, scene = o.scene;
  let Q = QUALITY[o.quality] || QUALITY.medium;
  const TIME = { value: 0 };   // the clock every living touch reads (one uniform object shared by their shaders)
  // the hazard's: its clock (still while calm), its level, the particles' pixels a unit at a unit's distance and their largest size
  const WT = { value: 0 }, HZ = { value: 1 }, PX = { value: 600 }, PXM = { value: 64 };
  let calm = false; try { calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* ignore */ }
  // the pooled lights: always there, dark when no region uses them
  const pool = [];
  for (let i = 0; i < LIGHTS; i++) { const L = new T.PointLight(0xffa860, 0, 6, 1.6); L.name = 'idle:sceneryLight' + i; scene.add(L); pool.push({ L, used: false, base: 0, fl: 0, ph: i * 1.7 }); }
  // the air: set once (fog on or off rebuilds every shader), pushed out of reach while no diorama shows
  const fog = new T.Fog(0x000000, 1e4, 2e4); scene.fog = fog;
  const bg = new T.Color(0x000000);
  let cur = null;              // { key, root, anims, it, t0, ms, done, token }
  let token = 0, ready = false, disposed = false, T0 = 0, camRef = null, rendRef = null;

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
    cur = { key, reg, root, anims: [], hzAnims: [], bins: {}, objects: 0, t0: performance.now(), ms: 0, maxStep: 0, compileMs: 0, done: false, token: ++token };
    const K = kit(cur);
    // (the build, then the region's hazard laid over it in a group of its own; a hazard that fails leaves the place standing)
    const hz = HAZARDS[key], c = cur;
    const all = function* () {
      yield* reg.build(K); if (!hz) return;
      const g = new T.Group(); g.name = 'idle:hazard'; g.visible = HZ.value > 0; root.add(g); c.hz = g; c.into = g;
      try { yield* hz(K); } catch (e) { console.warn('scenery: hazard ' + key + ': ' + (e && e.stack || e)); }
      c.into = null;
    };
    try { cur.it = all(); } catch (e) { console.warn('scenery: ' + key + ': ' + (e && e.message || e)); cur.done = true; cur.failed = true; }
    bg.setHex(reg.look.fog); fog.color.setHex(reg.look.fog);
  }
  function step(R) {
    if (!cur || cur.done || !cur.it) return;
    const t0 = performance.now();
    try {
      while (performance.now() - t0 < (shown ? BUDGET : FIRST)) { const t1 = performance.now(), r = cur.it.next(), d = performance.now() - t1; if (r.value === 'wait' && !r.done) { cur.steps = (cur.steps || 0) + 1; break; } if (d > cur.maxStep) { cur.maxStep = d; cur.maxAt = cur.steps; } (cur.log || (cur.log = [])).push(Math.round(d)); cur.steps = (cur.steps || 0) + 1; if (r.done) { if (!cur.joining) { cur.joining = true; cur.it = joinStill(cur); continue; } cur.done = true; break; } }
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
  let shown = false;
  function show(c) { shown = true; scene.add(c.root); c.root.updateMatrixWorld(true); c.root.matrixWorldAutoUpdate = false; ready = true; c.wait = null; c.buildMs = Math.round(performance.now() - c.t0); }
  function waiting(R) {
    const c = cur; if (!c || !c.wait) return;
    const ok = window.AFKPics ? window.AFKPics.linked(R, c.wait) : c.wait.every(m => { const p = R.properties.get(m).currentProgram; return !p || !p.isReady || p.isReady(); });
    if (ok || performance.now() - c.waitT > 4000) show(c);
  }

  // (Depthcrawl AFK) three turns the mirrored picture into its own form when the first shader that mirrors it is asked for, with two shaders of its
  // own it links on the spot (40 - 60 ms): the same two asked for here, off the frame, and kept
  let envW = null;
  function* envWarm(t) {
    if (envW || !rendRef || !T.PMREMGenerator) return;
    const R = rendRef, G = envW = new T.PMREMGenerator(R), was = R.getRenderTarget(); let L = [];
    try {
      G._setSize(t.image.width / 4); const rt = G._allocateTargets(); R.setRenderTarget(rt);
      G.compileEquirectangularShader(); G._compileMaterial(G._blurMaterial); L = [G._equirectMaterial, G._blurMaterial]; rt.dispose();
    } catch (e) { /* on the spot then */ }
    R.setRenderTarget(was);
    const ok = m => { const p = m && R.properties.get(m).currentProgram; return !p || !p.isReady || p.isReady(); };
    for (const t0 = performance.now(); !L.every(ok) && performance.now() - t0 < 2000;) yield 'wait';
  }

  // ---------------------------------------------------------------- the kit
  function kit(c) {
    const root = c.root;
    const hzTex = (k) => { const m = c.hzTex || (c.hzTex = {}); if (m[k]) return m[k]; const t = new T.CanvasTexture(hzCanvas(k)); if (k === 'noise') t.wrapS = t.wrapT = T.RepeatWrapping; if (k === 'leaf') t.colorSpace = T.SRGBColorSpace; return (m[k] = t); };
    const own = (obj, o2) => {
      o2 = o2 || {};
      if (o2.at) obj.position.set(o2.at[0], o2.at[1], o2.at[2]);
      if (o2.rot !== undefined) obj.rotation.y = o2.rot;
      if (o2.scale !== undefined) { if (Array.isArray(o2.scale)) obj.scale.set(o2.scale[0], o2.scale[1], o2.scale[2]); else obj.scale.setScalar(o2.scale); }
      const cast = !!o2.cast && Q.shadows, recv = o2.receive !== false && Q.shadows;
      obj.traverse(m => { if (m.isMesh || m.isInstancedMesh) { m.castShadow = cast && !(m.material && m.material.transparent); m.receiveShadow = recv;
        if (m.material && m.material.vertexColors && !m.geometry.attributes.color && m.geometry.attributes.position) aoAttr(T, m.geometry, () => 1); } });   // (a shaded stone on a piece with no shading of its own: white, not black)
      (c.into || root).add(obj); c.objects++;
      if (o2.merge && obj.isMesh) { const k = obj.material.uuid + (obj.castShadow ? 'c' : '') + (obj.geometry.attributes.color ? 'v' : ''); (c.bins[k] || (c.bins[k] = [])).push(obj); }
      return obj;
    };
    // (Depthcrawl AFK) a zone's place: its region's diorama in the zone's own tint (stone and earth: reg.tint; leaves and grass: reg.leaf)
    const ZT = c.reg && c.reg.tint ? new T.Color(c.reg.tint[0], c.reg.tint[1], c.reg.tint[2]) : null;
    const ZL = c.reg && (c.reg.leaf || c.reg.tint) ? (c.reg.leaf || c.reg.tint) : null;
    const zl = (a) => ZL ? [(a ? a[0] : 1) * ZL[0], (a ? a[1] : 1) * ZL[1], (a ? a[2] : 1) * ZL[2]] : a;
    const K = {
      T, S, q: Q, lane: LANE, ref: {},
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
        if (m.userData.afkC) m.color.copy(m.userData.afkC);   // (AFK: a cached material a zone tinted gets its own colour back)
        if (o2.tint) m.color.setRGB(o2.tint[0], o2.tint[1], o2.tint[2]);
        if (ZT) { if (!o2.tint && !m.userData.afkC) m.userData.afkC = m.color.clone(); m.color.multiply(ZT); }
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
        // (Depthcrawl AFK) a fire burnt down to cook on: its flames `low` times as high, its glow with them - the pan, the ladle and the hands over it can be seen
        if (p.low) g.traverse(m => { const mt = m.material; if (!mt || mt.blending !== T.AdditiveBlending) return; if (m.isSprite) { const c2 = mt.clone(); c2.opacity *= p.low * 0.6; m.material = c2; } else m.scale.multiplyScalar(p.low); });
        own(g, { at: [x, p.y || 0, z], rot: p.rot, scale: p.scale, cast: true }); g.userData.idleJoin = true;
        if (g.userData.anim || g.userData.near) g.userData.idleMoves = true;
        if (p.blob && !Q.shadows && D3.blob) { const b = D3.blob(p.blob); b.position.set(x, 0.006, z); root.add(b); }   // (its material is the figures' own: release() spares it)
        const ud = g.userData, ph = (p.seed || 1) * 1.37;
        if (ud.anim) c.anims.push((t) => { ud.anim(t, ph); g.updateMatrixWorld(true); });     // (the diorama's matrices are frozen: what moves updates its own)
        if (ud.near) c.anims.push((t, dt) => { ud.near(t, ph, 9, dt); g.updateMatrixWorld(true); });
        if (kind === 'brazier') (c.fires || (c.fires = [])).push([x, 1.0, z]);
        if (kind === 'brazier' && p.light !== false) K.light(x, 0.95, z, p.cold ? 0x8a9cff : 0xff8a3a, p.cold ? 1.1 : 1.3 * (p.low ? 0.4 : 1), p.cold ? 8 : 6, p.cold ? 0.2 : 0.3);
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
        (c.fires || (c.fires = [])).push([lp.x + Math.sin(p.face || 0) * 0.08, lp.y + 0.12, lp.z + Math.cos(p.face || 0) * 0.08]);
        if (p.light !== false) K.light(lp.x + Math.sin(p.face || 0) * 0.35, lp.y, lp.z + Math.cos(p.face || 0) * 0.35, 0xff9a48, p.lightK || 2.4, p.lightD || 6.5, 0.22);
        return g;
      },
      light(x, y, z, col, intensity, distance, flicker) {
        const p = pool.find(q => !q.used); if (!p) return null;
        p.used = true; p.L.position.set(x, y, z); p.L.color.setHex(col); p.base = intensity; p.L.intensity = intensity; p.L.distance = distance || 6; p.L.decay = 1.6; p.fl = flicker || 0;
        return p;
      },
      trees(list, o2) { if (ZL) { o2 = Object.assign({}, o2 || {}); o2.tint = zl(o2.tint); if (ZT) o2.bark = [(o2.bark ? o2.bark[0] : 1) * ZT.r, (o2.bark ? o2.bark[1] : 1) * ZT.g, (o2.bark ? o2.bark[2] : 1) * ZT.b]; } return S.trees(list, o2); },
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
        const m = S.grass(A.slice(0, n * 4), B.slice(0, n * 4), { tint: ZL ? zl(g.tint) : g.tint, sun: g.sun, sunCol: g.sunCol });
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
      // the same, fine enough for real relief, worked out a band of rows a step (yield* it)
      *rockFaceG(g) {
        const st = g.step, nx = Math.max(1, Math.round((g.x1 - g.x0) / st)), ny = Math.max(1, Math.round((g.y1 - g.y0) / st)), us = g.uv || 1;
        const geo = new T.PlaneGeometry(g.x1 - g.x0, g.y1 - g.y0, nx, ny); geo.translate((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, 0);
        const P = geo.attributes.position, U = geo.attributes.uv, col = new Float32Array(P.count * 3); let t0 = performance.now();
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i), y = P.getY(i), d = g.dz(x, y); P.setZ(i, g.z + d); U.setXY(i, x * us, y * us); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = g.ao ? g.ao(x, y, d) : 1;
          if ((i & 255) === 0 && performance.now() - t0 > SLICE) { yield; t0 = performance.now(); }
        }
        geo.setAttribute('color', new T.BufferAttribute(col, 3)); yield; geo.computeVertexNormals(); geo.computeBoundingSphere();
        const m = new T.Mesh(geo, g.mat); m.name = 'idle:rockFace'; return own(m, { receive: true });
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
        if (o.light !== false) { const sc = o.scale || 0.55, rr = o.rot || 0; c.forge = K.light(x + Math.sin(rr) * 0.45 * sc, 0.5 * sc, z + Math.cos(rr) * 0.45 * sc, 0xff6a20, 1.6, 5, 0.25); }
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
      },
      // a texture to the card now, in a step of the build, not in the first frame that draws it
      upload(t) { if (rendRef && t) try { rendRef.initTexture(t); } catch (e) { /* drawn later then */ } },
      // a surface of RECIPES as a material (yield* it): o { rep:[u, v] tiles a texture unit, tint:[r,g,b], vc (vertex shading), ns (normal
      // strength), glow (emissive colour of the grooves), glowK, env (mirrors the lamp-lit vault: metal), metal (0..1 times the map's) }.
      // Low quality leaves out the normal map.
      *surface(name, o) {
        o = o || {}; const Sd = yield* surfMake(name), rep = o.rep || [1, 1], ts = [];
        const map = surfTex(T, Sd, 'col', rep), orm = surfTex(T, Sd, 'orm', rep); ts.push(map, orm);
        const m = new T.MeshStandardMaterial({ map, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: o.metal === undefined ? 1 : o.metal, vertexColors: !!o.vc });
        if (o.tint) m.color.setRGB(o.tint[0], o.tint[1], o.tint[2]);
        if (ZT) m.color.multiply(ZT);
        if (Q.density > 0.5) { m.normalMap = surfTex(T, Sd, 'nrm', rep); m.normalScale.set(o.ns || 1, o.ns || 1); ts.push(m.normalMap); }
        if (Sd.emi && o.glow) { m.emissiveMap = surfTex(T, Sd, 'emi', rep); m.emissive = new T.Color(o.glow); m.emissiveIntensity = o.glowK || 1; ts.push(m.emissiveMap); }
        if (o.env) { yield* envWarm(K.envTex()); m.envMap = K.envTex(); m.envMapIntensity = o.env; }
        for (const t of ts) { K.upload(t); yield; }
        return m;
      },
      envTex() { if (!c.env) { const t = new T.CanvasTexture(envCanvas()); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace; c.env = t; } return c.env; },
      // a sawn timber from corner to corner, its arrises eased, the grain (a texture's v) running along its length: ao(x, y) its shading
      beam(mat, x0, y0, z0, x1, y1, z1, ao) {
        const ex = [x1 - x0, y1 - y0, z1 - z0], ax = ex.indexOf(Math.max(ex[0], ex[1], ex[2])), L = ex[ax];
        const a = ax === 0 ? ex[2] : ex[0], b = ax === 1 ? ex[2] : ex[1], c2 = Math.min(0.022, a * 0.16, b * 0.16), sh = new T.Shape(), hx = a / 2, hy = b / 2;
        sh.moveTo(-hx + c2, -hy); sh.lineTo(hx - c2, -hy); sh.quadraticCurveTo(hx, -hy, hx, -hy + c2); sh.lineTo(hx, hy - c2); sh.quadraticCurveTo(hx, hy, hx - c2, hy);
        sh.lineTo(-hx + c2, hy); sh.quadraticCurveTo(-hx, hy, -hx, hy - c2); sh.lineTo(-hx, -hy + c2); sh.quadraticCurveTo(-hx, -hy, -hx + c2, -hy);
        const geo = new T.ExtrudeGeometry(sh, { depth: L, steps: Math.max(1, Math.ceil(L / 0.4)), bevelEnabled: false, curveSegments: 3 }); geo.translate(0, 0, -L / 2);
        if (ax === 0) geo.rotateY(Math.PI / 2); else if (ax === 1) geo.rotateX(-Math.PI / 2);
        geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); geo.clearGroups();
        aoAttr(T, geo, (x, y) => ao ? ao(x, y) : ramp((y - y0) / 0.25, 0.5));
        return own(new T.Mesh(geo, mat), { cast: true, merge: true });
      },
      // iron bolt heads (hexagonal, a washer under each) facing +z at [[x, y, z]], or turned by rx/ry
      bolts(list, mat, o) {
        o = o || {}; const r = o.r || 0.02, hg = new T.CylinderGeometry(r * 0.92, r, r * 0.7, 6), wg = new T.CylinderGeometry(r * 1.45, r * 1.45, r * 0.22, 12);
        for (const [x, y, z] of list) for (const [g, dz] of [[wg, r * 0.11], [hg, r * 0.22 + r * 0.35]]) {
          const q = g.clone(); q.rotateX(Math.PI / 2); q.translate(0, 0, dz); if (o.rx) q.rotateX(o.rx); if (o.ry) q.rotateY(o.ry); q.translate(x, y, z); own(new T.Mesh(q, mat), { merge: true, cast: false });
        }
        hg.dispose(); wg.dispose();
      },
      // a flat iron strap w x h (turned rz in its plane) on a face toward +z at (x, y, z), bolted through at its ends
      strap(x, y, z, w, h, mat, rz) {
        const g = S.rbox(w, h, 0.014, 0.005).clone(); g.translate(0, 0, 0.007); if (rz) g.rotateZ(rz); g.translate(x, y, z);
        const U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, P.getX(i) * 2 + P.getZ(i) * 2, P.getY(i) * 2);
        own(new T.Mesh(g, mat), { merge: true, cast: false });
        const L = Math.max(w, h) / 2 - Math.min(w, h) * 0.6, c = Math.cos(rz || 0), s = Math.sin(rz || 0), along = w >= h ? [c, s] : [-s, c];
        K.bolts([[x + along[0] * L, y + along[1] * L, z + 0.014], [x - along[0] * L, y - along[1] * L, z + 0.014]], mat, { r: Math.min(w, h) * 0.24 });
      },
      // a cast gear wheel (machine part, axle along z, centred, turn it with rotation.z): a toothed rim (bevelled teeth, a near-involute flank, a
      // filleted root), arms with filleted windows and a rib down each, a chamfered hub, its bolts and a nut on the shaft; grime shaded into
      // its recesses (vertex colours). o { m (module: tooth size), n (teeth), th, arms, mat } -> Mesh; its pitch radius in userData.rp
      gear2(o) {
        const m = o.m, n = o.n, rp = m * n / 2, ra = rp + m, rr = rp - 1.25 * m, bv = m * 0.12, th = o.th || m * 3, ri = rr - 1.7 * m, rh = Math.max(m * 2.2, rp * 0.17), rs = rh * 0.42;
        const PR = [[rr - bv, 0.78], [rr + 0.25 * m, 0.6], [rp - 0.45 * m, 0.535], [rp, 0.5], [rp + 0.45 * m, 0.42], [ra - 0.2 * m, 0.32], [ra - bv, 0.24]], pa = Math.PI / n;
        const sh = new T.Shape(); let first = true;
        const P = (r, a) => { const x = Math.cos(a) * r, y = Math.sin(a) * r; if (first) { sh.moveTo(x, y); first = false; } else sh.lineTo(x, y); };
        for (let k = 0; k < n; k++) {
          const a = k / n * Math.PI * 2;
          for (let i = 0; i < PR.length; i++) P(PR[i][0], a - PR[i][1] * pa);
          P(ra - bv, a); for (let i = PR.length - 1; i >= 0; i--) P(PR[i][0], a + PR[i][1] * pa);
          for (let s = 1; s < 3; s++) P(rr - bv - m * 0.08 * Math.sin(s / 3 * Math.PI), a + 0.78 * pa + s / 3 * (2 * pa - 1.56 * pa));
        }
        sh.closePath(); const hole = new T.Path(); hole.absarc(0, 0, ri, 0, Math.PI * 2, true); sh.holes.push(hole);
        const parts = [];
        const ext = (shape, depth, b2, segs) => { const g = new T.ExtrudeGeometry(shape, { depth: depth - b2 * 2, bevelEnabled: b2 > 0, bevelThickness: b2, bevelSize: b2 * 0.9, bevelSegments: segs || 2, curveSegments: 6 }); g.translate(0, 0, -(depth - b2 * 2) / 2); return g; };
        parts.push(ext(sh, th, bv));
        // the arms: a web with windows (filleted) cut through it, thinner than the rim; a rib down each arm's middle
        const na = o.arms || (rp > 0.45 ? 6 : rp > 0.25 ? 4 : 0), tw = th * 0.46, wo = ri + m * 0.4, web = new T.Shape(); web.absarc(0, 0, wo, 0, Math.PI * 2, false);
        const ah = Math.max(m * 1.1, rp * 0.07), fr = Math.min(m * 1.6, (ri - rh) * 0.18);
        if (na) {
          const Ro = ri - m * 0.9, Ri = rh + m * 1.2;
          for (let k = 0; k < na; k++) {
            const a0 = k / na * Math.PI * 2, a1 = (k + 1) / na * Math.PI * 2, d0 = Math.asin(Math.min(0.9, ah / Ro)), d1 = Math.asin(Math.min(0.9, ah / Ri)), hp = new T.Path();
            const pt = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], C1 = pt(Ro, a0 + d0), C2 = pt(Ro, a1 - d0), C3 = pt(Ri, a1 - d1), C4 = pt(Ri, a0 + d1);
            const tow = (A, B, d) => { const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); return [A[0] + dx / l * d, A[1] + dy / l * d]; };
            const s0 = tow(C1, C4, fr); hp.moveTo(s0[0], s0[1]); const e1 = pt(Ro, a0 + d0 + fr / Ro); hp.quadraticCurveTo(C1[0], C1[1], e1[0], e1[1]);
            for (let s = 1; s < 8; s++) { const q = pt(Ro, a0 + d0 + fr / Ro + (a1 - a0 - 2 * d0 - 2 * fr / Ro) * s / 8); hp.lineTo(q[0], q[1]); }
            const e2 = pt(Ro, a1 - d0 - fr / Ro); hp.lineTo(e2[0], e2[1]); const s2 = tow(C2, C3, fr); hp.quadraticCurveTo(C2[0], C2[1], s2[0], s2[1]);
            const s3 = tow(C3, C2, fr); hp.lineTo(s3[0], s3[1]); const e3 = pt(Ri, a1 - d1 - fr / Ri); hp.quadraticCurveTo(C3[0], C3[1], e3[0], e3[1]);
            const e4 = pt(Ri, a0 + d1 + fr / Ri); hp.lineTo(e4[0], e4[1]); const s4 = tow(C4, C1, fr); hp.quadraticCurveTo(C4[0], C4[1], s4[0], s4[1]); hp.lineTo(s0[0], s0[1]);
            web.holes.push(hp);
          }
        } else { for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, rc = (ri + rh) / 2, hp = new T.Path(); hp.absarc(Math.cos(a) * rc, Math.sin(a) * rc, (ri - rh) * 0.28, 0, Math.PI * 2, true); if (ri - rh > m * 3) web.holes.push(hp); } }
        { const hh = new T.Path(); hh.absarc(0, 0, rh * 0.95, 0, Math.PI * 2, true); web.holes.push(hh); }
        parts.push(ext(web, tw, Math.min(bv, tw * 0.15), 1));
        if (na) for (let k = 0; k < na; k++) { const a = k / na * Math.PI * 2, L = ri - rh, rib = S.rbox(L, ah * 0.55, th * 0.86, ah * 0.2).clone(); rib.translate((ri + rh) / 2, 0, 0); rib.rotateZ(a); parts.push(rib); }
        // the hub: chamfered, longer than the rim is thick; six bolts on its face; the shaft's nut
        const hl = th * 1.6, ch = Math.min(rh * 0.15, hl * 0.12), hub = new T.LatheGeometry([[rs, -hl / 2], [rh - ch, -hl / 2], [rh, -hl / 2 + ch], [rh, hl / 2 - ch], [rh - ch, hl / 2], [rs, hl / 2]].map(q => new T.Vector2(q[0], q[1])), 28);
        hub.rotateX(Math.PI / 2); parts.push(hub);
        const br = Math.max(0.008, rh * 0.11), hx = new T.CylinderGeometry(br * 0.9, br, br * 0.8, 6); hx.rotateX(Math.PI / 2);
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.3, q = hx.clone(); q.translate(Math.cos(a) * (rh + rs) / 2, Math.sin(a) * (rh + rs) / 2, hl / 2 + br * 0.4); parts.push(q); }
        const nut = new T.CylinderGeometry(rs * 1.25, rs * 1.35, rs * 0.9, 6); nut.rotateX(Math.PI / 2); nut.translate(0, 0, hl / 2 + rs * 0.45); parts.push(nut);
        const sh2 = new T.CylinderGeometry(rs * 0.72, rs * 0.72, rs * 0.7, 16); sh2.rotateX(Math.PI / 2); sh2.translate(0, 0, hl / 2 + rs * 1.1); parts.push(sh2); hx.dispose();
        // one geometry: positions, normals, uvs (in units: the metal's texture tiles by its repeat) and the grime in the hollows
        const geo = joinGeos(T, parts), Pp = geo.attributes.position, col = new Float32Array(Pp.count * 3), Uu = geo.attributes.uv;
        for (let i = 0; i < Pp.count; i++) {
          const x = Pp.getX(i), y = Pp.getY(i), z = Pp.getZ(i), r = Math.hypot(x, y), deep = Math.abs(z) < th * 0.42 ? 1 : 0.35;
          let k = 0.82 - deep * (0.42 * Math.exp(-(((r - ri) / (1.4 * m)) ** 2)) + 0.4 * Math.exp(-(((r - rh) / (1.6 * m)) ** 2)));
          if (r > rp) k = Math.min(1, k + 0.18 * (r - rp) / m); if (Math.abs(z) > th * 0.48 && r > ri) k += 0.08;
          col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.max(0.25, Math.min(1, k));
        }
        geo.setAttribute('color', new T.BufferAttribute(col, 3));
        const me = new T.Mesh(geo, o.mat); me.userData.rp = rp; me.userData.dcNoJoin = true; me.name = 'idle:gear'; return me;
      },
      // a flanged bearing on a timber face toward +z: a square plate, four bolts, a round housing; the shaft (radius rs) through it
      bearing(x, y, z, rs, mat, o) {
        o = o || {}; const s = rs * 5, g = S.rbox(s, s, s * 0.14, s * 0.06).clone(); g.translate(x, y, z + s * 0.07); own(new T.Mesh(g, mat), { merge: true, cast: true });
        const hb = new T.CylinderGeometry(rs * 1.7, rs * 2.1, s * 0.4, 24); hb.rotateX(Math.PI / 2); hb.translate(x, y, z + s * 0.14 + s * 0.2); own(new T.Mesh(hb, mat), { merge: true, cast: true });
        K.bolts([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * s * 0.36, y + b * s * 0.36, z + s * 0.14]), mat, { r: s * 0.075 });
        if (o.shaft) { const sg = new T.CylinderGeometry(rs, rs, o.shaft, 18); sg.rotateX(Math.PI / 2); sg.translate(x, y, z + o.shaft / 2 - 0.05); own(new T.Mesh(sg, o.shaftMat || mat), { merge: true, cast: true }); }
      },
      // a model shipped beside the page (yield* it): its data, or null when it cannot be had (the place builds without it)
      *model(name) {
        const G = window.DCIdleScenery || (window.DCIdleScenery = {});
        if (!G[name] && !MODEL_ST[name]) {
          MODEL_ST[name] = 'loading'; const s = document.createElement('script'); s.src = 'models/scenery-' + name + '.js'; s.async = true;
          s.onload = () => { MODEL_ST[name] = G[name] ? 'ok' : 'bad'; }; s.onerror = () => { MODEL_ST[name] = 'bad'; }; document.head.appendChild(s);
        }
        const t0 = performance.now(); while (!G[name] && MODEL_ST[name] === 'loading' && performance.now() - t0 < 10000) yield 'wait';
        return G[name] || null;
      },
      // a mesh from a model's data { box:[x0,y0,z0,x1,y1,z1], p (Uint16 positions over the box), n (Int8 normals), c (Uint8 rgb), i (Uint16|Uint32
      // indices), i32 } -> BufferGeometry, its uvs projected on the box's sides (for a detail texture)
      modelGeo(d) {
        const p = b64(d.p, Uint16Array), nn = b64(d.n, Int8Array), cc = b64(d.c, Uint8Array), ix = b64(d.i, d.i32 ? Uint32Array : Uint16Array), B = d.box, nv = p.length / 3;
        const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
        for (let i = 0; i < nv; i++) {
          for (let a = 0; a < 3; a++) { pos[i * 3 + a] = B[a] + (B[a + 3] - B[a]) * p[i * 3 + a] / 65535; nor[i * 3 + a] = nn[i * 3 + a] / 127; col[i * 3 + a] = Math.pow(cc[i * 3 + a] / 255, 2.2); }
          const ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]), az = Math.abs(nor[i * 3 + 2]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
          if (ax >= ay && ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
        }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
        g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeBoundingSphere(); return g;
      },
      // ---- the hazard's pieces (HAZARDS): into the hazard group, shown at the setHazard level, moving on the hazard clock (still while calm)
      // a field of particles, one draw: o { n (at level 1, scaled by the quality), box:[x0, y0, z0, x1, y1, z1] (they wrap through it), vel:[x, y, z]
      // units/s, gust (more x speed in gusts that sweep along x), sway:[x, y, z], swayF, size (units), col, col2 (each a mix of the two), alpha,
      // add (additive), map: 'dot'|'puff'|'streak'|'drop'|'wisp'|'eyes'|'bubble' (a sprite), 'leaf'|'glyph' (one of four, turning: spin, flip
      // tumbles it), 'ring' (a bubble that swells and pops, flattened by sq), tw/twK (twinkle speed, depth), life (cycles/s), win (the part of
      // a life it shows), blink, grow (bigger as it rises), lean (drifts x as it rises), ef:[x, y, z] the edges it fades in at (box parts),
      // front (its alpha in front of the battle), k (brightness: its colours times k) } -> its material (uniforms.uAlpha to pulse it)
      drift(o) {
        const n0 = K.n(o.n); if (!n0) return null;
        const N = Math.round(n0 * DEN), R = rng(o.seed || (n0 * 131 + (o.box[0] * 7 | 0) + 977)), p = new Float32Array(N * 3), a = new Float32Array(N * 4);
        for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = R(); for (let k = 0; k < 4; k++) a[i * 4 + k] = R(); }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p, 3)); geo.setAttribute('aR', new T.BufferAttribute(a, 4));
        const b = o.box, map = o.map || 'dot', V = (v) => new T.Vector3(v ? v[0] : 0, v ? v[1] : 0, v ? v[2] : 0);
        const m = new T.ShaderMaterial({
          uniforms: { uT: WT, uLv: HZ, uPx: PX, uMax: PXM, uDen: { value: DEN }, uB0: { value: new T.Vector3(b[0], b[1], b[2]) }, uBS: { value: new T.Vector3(Math.max(1e-3, b[3] - b[0]), Math.max(1e-3, b[4] - b[1]), Math.max(1e-3, b[5] - b[2])) },
            uVel: { value: V(o.vel) }, uSway: { value: V(o.sway) }, uEF: { value: V(o.ef || [0.07, 0.07, 0.07]) }, uSwayF: { value: o.swayF || 1 }, uGust: { value: o.gust || 0 },
            uSize: { value: (o.size || 0.04) * 1.6 }, uAlpha: { value: o.alpha === undefined ? 1 : o.alpha }, uFront: { value: o.front === undefined ? 0.3 : o.front }, uSpin: { value: o.spin || 0 },
            uTw: { value: o.tw || 0 }, uTwK: { value: o.twK || 0 }, uLife: { value: o.life || 0 }, uWin: { value: o.win || 1 }, uBlink: { value: o.blink || 0 }, uGrow: { value: o.grow || 0 }, uLean: { value: o.lean || 0 },
            uCol: { value: new T.Color(o.col === undefined ? 0xffffff : o.col).multiplyScalar(o.k || 1) }, uCol2: { value: new T.Color(o.col2 === undefined ? (o.col === undefined ? 0xffffff : o.col) : o.col2).multiplyScalar(o.k || 1) },
            uMap: { value: hzTex(map === 'ring' ? 'dot' : map) }, uMode: { value: map === 'ring' ? 2 : map === 'leaf' || map === 'glyph' ? 1 : 0 }, uAdd: { value: o.add ? 1 : 0 },
            uAtlas: { value: map === 'leaf' || map === 'glyph' ? 1 : 0 }, uFlip: { value: o.flip ? 1 : 0 }, uSq: { value: o.sq || 1 },
            fogColor: { value: new T.Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 } },
          vertexShader: HZ_PTS_VS, fragmentShader: HZ_PTS_FS, transparent: true, depthWrite: false, fog: true, blending: o.add ? T.AdditiveBlending : T.NormalBlending
        });
        const pts = new T.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = o.order || 4; pts.name = 'idle:hz:' + map; own(pts, { receive: false }); return m;
      },
      // a sheet of haze: lying at y over x0..x1, z0..z1, or (vert) standing at z over x0..x1, y0..y1: o { col, col2, opacity, add, sc:[x, y] noise
      // per unit, v1, v2 (its two layers' drift: the picture moves against it), warp (curl), pulse, pulseF, lane / front (its alpha in the
      // battle's lane / in front of it), edge:[sides, near or foot, far or top] fades (0..0.5 of it), lo, hi (where the noise turns to haze) }
      haze(o) {
        const vert = !!o.vert, geo = vert ? new T.PlaneGeometry(o.x1 - o.x0, o.y1 - o.y0) : new T.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0);
        if (vert) geo.translate((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, o.z); else { geo.rotateX(-Math.PI / 2); geo.translate((o.x0 + o.x1) / 2, o.y, (o.z0 + o.z1) / 2); }
        const e = o.edge || [0.1, 0.1, 0.1], v2 = (v, d) => new T.Vector2(v ? v[0] : d[0], v ? v[1] : d[1]);
        const m = new T.ShaderMaterial({
          uniforms: { uT: WT, uLv: HZ, uMap: { value: hzTex('noise') }, uCol: { value: new T.Color(o.col) }, uCol2: { value: new T.Color(o.col2 === undefined ? o.col : o.col2) },
            uEdge: { value: new T.Vector3(e[0], e[1], e[2]) }, uV1: { value: v2(o.v1, [0.01, 0]) }, uV2: { value: v2(o.v2, [-0.01, 0.005]) }, uSc: { value: v2(o.sc, [0.1, 0.1]) },
            uOp: { value: (o.opacity || 0.3) * 1.5 }, uAdd: { value: o.add ? 1 : 0 }, uWarp: { value: o.warp || 0 }, uPulse: { value: o.pulse || 0 }, uPulseF: { value: o.pulseF || 1 },
            uLane: { value: o.lane === undefined ? 1 : o.lane }, uFront: { value: o.front === undefined ? 0.3 : o.front }, uVert: { value: vert ? 1 : 0 }, uLo: { value: o.lo === undefined ? 0.2 : o.lo }, uHi: { value: o.hi === undefined ? 0.72 : o.hi },
            fogColor: { value: new T.Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 } },
          vertexShader: HZ_HAZE_VS, fragmentShader: HZ_HAZE_FS, transparent: true, depthWrite: false, fog: true, side: T.DoubleSide, blending: o.add ? T.AdditiveBlending : T.NormalBlending
        });
        const me = new T.Mesh(geo, m); me.renderOrder = o.order || 3; me.name = 'idle:hz:haze'; own(me, { receive: false }); return m;
      },
      // heat shimmer (one a diorama, only High has it): o { quads:[[x0, x1, y0, y1, z]], k }. When it is drawn, the band of the
      // picture its quads cover on screen (not the whole picture) is copied, and the quads draw that band back slightly bent.
      shimmer(o) {
        const pos = [], uv = [], idx = [], ends = [];
        for (const [x0, x1, y0, y1, z] of o.quads) {
          const n = pos.length / 3; pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
          const yt = y0 + 0.95 * (y1 - y0); // above this the shader discards (k < 0.01)
          for (const v of [[x0, y0, z], [x1, y0, z], [x1, yt, z], [x0, yt, z]]) ends.push(new T.Vector3(...v));
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
        const m = new T.ShaderMaterial({ uniforms: { uFB: { value: null }, uMap: { value: hzTex('noise') }, uRes: { value: new T.Vector2(1, 1) }, uY0: { value: 0 }, uT: WT, uLv: HZ, uK: { value: o.k || 0.008 } },
          vertexShader: HZ_HAZE_VS, fragmentShader: HZ_SHIM_FS, transparent: true, depthWrite: false });
        const me = new T.Mesh(geo, m); me.renderOrder = -1; me.name = 'idle:hz:shimmer';
        const sz = new T.Vector2(), at = new T.Vector2(), v = new T.Vector3();
        me.onBeforeRender = (r, sc, cam) => {
          r.getDrawingBufferSize(sz);
          let lo = 1, hi = -1;
          for (const e of ends) { v.copy(e).applyMatrix4(me.matrixWorld).project(cam); if (v.y < lo) lo = v.y; if (v.y > hi) hi = v.y; }
          const pad = 12, y0 = Math.max(0, Math.floor((Math.max(-1, lo) * 0.5 + 0.5) * sz.y) - pad), y1 = Math.min(sz.y, Math.ceil((Math.min(1, hi) * 0.5 + 0.5) * sz.y) + pad);
          const h = Math.max(32, Math.min(sz.y, Math.ceil((y1 - y0) / 32) * 32)); // rounded up, so a small camera move does not remake it
          let fb = m.uniforms.uFB.value;
          if (!fb || fb.image.width !== sz.x || fb.image.height !== h) { if (fb) fb.dispose(); fb = new T.FramebufferTexture(sz.x, h); fb.minFilter = fb.magFilter = T.LinearFilter; m.uniforms.uFB.value = fb; m.uniforms.uRes.value.set(sz.x, h); }
          at.set(0, Math.max(0, Math.min(y0, sz.y - h))); m.uniforms.uY0.value = at.y;
          r.copyFramebufferToTexture(at, fb);
        };
        own(me, { receive: false }); return m;
      },
      // a hot glow laid on the floor (or, upright, on a wall facing +z), pulsing with pulse(t) 0..1+: o { x, y, z, w, d, col, opacity, pulse, upright }
      hzGlow(o) {
        const geo = new T.PlaneGeometry(o.w, o.d); if (!o.upright) geo.rotateX(-Math.PI / 2);
        const m = new T.MeshBasicMaterial({ map: hzTex('glow'), color: o.col, transparent: true, opacity: o.opacity, blending: T.AdditiveBlending, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
        const me = new T.Mesh(geo, m); me.position.set(o.x, o.y || 0.01, o.z); me.renderOrder = o.order || 2; me.name = 'idle:hz:glow'; own(me, { receive: false });
        c.hzAnims.push((t, dt, lv) => { m.opacity = o.opacity * Math.min(lv, 1.6) * (o.pulse ? o.pulse(t) : 1); });
        return m;
      },
      // one of the pooled lights for the hazard (null when none is free): intensity times fn(t, pool entry) times the level (fn may move it)
      hzLight(x, y, z, col, intensity, distance, fn) {
        const p = K.light(x, y, z, col, intensity, distance, 0); if (!p) return null;
        c.hzAnims.push((t, dt, lv) => { p.base = intensity * (fn ? fn(t, p) : 1) * Math.min(lv, 1.5); p.L.intensity = p.base; });
        return p;
      },
      // a light the place already has (a pool entry), its strength swung by fn(t) as far as the level takes it
      hzPulse(p, fn) {
        const b0 = p.base;
        c.hzAnims.push((t, dt, lv) => { p.base = b0 * (1 + (fn(t) - 1) * Math.min(lv, 1.5)); if (!p.fl) p.L.intensity = p.base; });
      },
      hzAnim(fn) { c.hzAnims.push(fn); },   // fn(t hazard clock, dt, level) every frame
      fires() { return c.fires || []; },    // where the torches and braziers burn: [[x, y, z]]
      forgeLight() { return c.forge || null; }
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
    get pool() { return pool; },   // (Depthcrawl AFK: the pooled lights, for a place that hands them round itself - places3d.js)
    setHazard(level) { const v = Math.max(0, +level || 0); HZ.value = v; if (cur && cur.hz) cur.hz.visible = v > 0; },
    get hazard() { return HZ.value; },
    setCalm(on) { calm = !!on; },
    get calm() { return calm; },
    setQuality(q) {
      const nq = QUALITY[q] || QUALITY.medium; if (nq === Q) return; const old = Q; Q = nq;
      if (cur && !cur.none && (old.density !== Q.density || old.shadows !== Q.shadows || old.grass !== Q.grass)) { const k = cur.key; freeCurrent(); start(k); }
    },
    frame(dt, view, R) {
      if (disposed) return;
      camRef = view && view.camera || camRef; if (R) rendRef = R;
      if (cur && !cur.done) { if (cur.fresh === undefined) cur.fresh = 0; else if (!(view && view.busy && view.busy()) || ++cur.fresh > 3) { cur.fresh = 0; step(R); } } else if (cur && cur.wait && R) waiting(R);
      T0 += dt; TIME.value = T0; S.tick(T0); if (!calm) WT.value += dt;
      if (!ready || !cur) return;
      const L = cur.reg.look, D0 = view && view.D0 || 6;
      fog.near = D0 + L.near; fog.far = D0 + L.far;
      if (camRef) { if (cur.sky) { cur.sky.position.copy(camRef.position); cur.sky.updateMatrixWorld(); } if (cur.rings) for (const r of cur.rings) { r.position.set(camRef.position.x, 0, camRef.position.z); r.updateMatrixWorld(); } }
      if (cur.motes && R) cur.motes.uniforms.uH.value = R.domElement.height / (2 * Math.tan(15 * Math.PI / 180));
      for (const p of pool) if (p.used && p.fl) p.L.intensity = p.base * (1 + p.fl * (0.55 * Math.sin(T0 * 11 + p.ph) + 0.3 * Math.sin(T0 * 17.3 + p.ph * 2) + 0.15 * Math.sin(T0 * 29 + p.ph)));
      for (const a of cur.anims) a(T0, dt);
      if (R) { const fov = camRef && camRef.fov || 30; PX.value = R.domElement.height / (2 * Math.tan(fov * Math.PI / 360)); PXM.value = 64 * R.getPixelRatio(); }
      for (const a of cur.hzAnims) a(WT.value, calm ? 0 : dt, HZ.value);
    },
    info() {
      return { key: cur ? cur.key : null, ready, building: M.building, buildMs: cur ? (cur.buildMs || Math.round(cur.ms)) : 0, stepMs: cur ? Math.round(cur.ms) : 0,
        maxStepMs: cur ? Math.round(cur.maxStep || 0) : 0, maxStepAt: cur ? cur.maxAt : 0, stepLog: cur && cur.log ? cur.log.slice() : [], steps: cur ? cur.steps : 0, compileMs: cur ? Math.round(cur.compileMs || 0) : 0, objects: cur ? cur.objects : 0,
        lights: pool.filter(p => p.used).length, quality: Q.name, failed: !!(cur && cur.failed), hazard: { level: HZ.value, calm, shown: !!(cur && cur.hz && cur.hz.visible), parts: cur && cur.hz ? cur.hz.children.length : 0 } };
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
