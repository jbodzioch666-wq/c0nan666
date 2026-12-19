/* ==========================================================================
   Depthcrawl Idle - scene3d.js : the battle scene drawn with the 3D figures
   --------------------------------------------------------------------------
   One classic script, one global: DCScene3D. It owns a WebGL canvas laid
   over the painted 2D backdrop and the figures in it: the hero, the hired
   party and the monster, all made with DC3D (m3d.js). Once the region's 3D
   place (scenery3d.js) is built the canvas is opaque and the painting under
   it no longer shows; until then (and without scenery3d.js) it is clear but
   for the figures, and ui.js keeps painting the backdrop under it. Every 2D
   overlay is ui.js's own. It knows nothing of the game rules: ui.js turns
   the core's events into the calls below.

   DCScene3D.available()  -> true when DC3D/THREE are loaded and WebGL works
   DCScene3D.QUALITY      { high, medium, low } the settings of each level
   DCScene3D.create(o)    -> scene | null (the renderer could not be made)
       o = { under: the backdrop <canvas> (the WebGL canvas goes right after it),
             quality: 'high'|'medium'|'low', heroClass: 'Hero', calm: reduced motion (optional),
             onLost(), onRestored() : WebGL context lost / back }

   scene
     .quality / .setQuality(q)       re-makes the renderer, rebuilds figures whose detail changed
     .layout({w, h, groundY, plateBottom, plateLeft, plateRight})   CSS px, every frame
     .setBiome(key)                  lights and tint of the region, and its 3D place (scenery3d.js), built over a few frames
     .opaque                         true while the region's place is built and drawn: the canvas then covers the painted
                                     backdrop (ui.js need not paint it, and draws its floor marks above the canvas instead)
     .scenery                        the scenery manager (DCScenery3D), or null without scenery3d.js
     .hazard                         (get/set) the region hazard's weather level, passed to the scenery's setHazard (0 none)

     .setParty([{id, cls, row, slot}])   hired companions, in order (new ones walk in). row 0 front | 1 back, slot 0..3
                                     (its index among its row's members): optional, both or neither; without them the
                                     default formation (front fighter, rogue, barbarian, paladin; back cleric, ranger,
                                     wizard, warlock). A member on screen whose spot changes walks there (~1.6 units/s,
                                     its 'walk' clip, blows still struck on the way); with .calm it is there at once
     .calm                           (get/set) reduced motion: spot changes are instant. Defaults to o.calm, else the
                                     system's prefers-reduced-motion
     .setMonster(spec, fresh)        spec = {key, entry, boss, scale, ring} | null; fresh: it rises (spawn). scale: an
                                     extra size for a plain monster (an elite 1.12, a split copy 0.8); ring: '#rrggbb', a
                                     ring of that colour on the floor round its feet (the elite's mark; ui.js paints it on
                                     the backdrop while the place is not up, and it is drawn here, on the floor, once it is)
     .killMonster(delay, {boss})     the current monster falls `delay` s from now, then fades
     .attack(who, kind) -> s         who = 'hero' | party id | 'mon'; kind = 'hit'|'spell'|'breath'
                                     for the monster. Plays the blow if the figure is free
                                     (never restarts a clip) and returns when it lands. A companion strikes with
                                     its own clip (the casters - cleric, wizard, warlock - 'cast', the ranger its bow),
                                     so attack(id) is also the spell call: it returns the seconds to the release point.
     .hurt(who, strength)            the hit flash (rate-limited): the hero, the monster or any companion id
     .downed                         true while the hero lies dead in the scene
     .heroDeath() / .heroRevive(o) / .walkIn() / .cheer() / .setEnraged(b)   (heroRevive({inPlace:true}): up where he fell)

     .floorRings([{k, a, w, col}])   while opaque: rings on the 3D floor round the hero's feet, under the figures (level up,
                                     ascend). k radius in hero heights, a opacity, w line weight 0..1, col '#rrggbb'; [] clears them
     .anchor(who) -> {x, y, size, cx, cy, top, hw} | null   CSS px: feet, height, body centre, half its width
     .pending() -> [{who, cls|entry, x, y, size}]       figures not built yet (draw a stand-in)
     .busy() -> bool                 figures are being built
     .frame(dt, visible) -> bool     advance and draw (false: nothing drawn)
     .info()                         figures, party [{id, row, slot, x, z, tx, tz, walking}], renderer.info, quality,
                                     camera scale, fx (the effects' info(), or null)
     .fx                             the skill effects manager (DCFx3D, fx3d.js) drawn in this scene, or null without it.
                                     Made with the renderer, updated each frame between the camera fit and the render,
                                     warmed again when the renderer is remade (quality) or the region's place comes up,
                                     follows the quality and .calm, disposed with the scene
     .cast(kind, from, to, opts) -> {duration, hitAt, ...} | null   an fx3d effect between two figures: from / to =
                                     'hero' | 'mon' | party id | null (to null: on `from` only); null when there is no
                                     fx manager or `from` (or a named `to`) is not standing built in the scene
     .fxStop(who, kind)              ends that effect on that figure now (a shield breaks, a rage dies down)
     .fxHit(who, from)               the figure is struck: a shield round it ripples
     .dispose()
   ========================================================================== */
(function () {
'use strict';

const QUALITY = {
  //            pixel ratio cap, antialias, shadow maps, hero/monster coarse (0 = the game's own), party
  //            members updated every frame (the rest every `every` frames), monster cache
  high:   { name: 'High',   pr: 2,   aa: true,  shadows: true,  heroCoarse: 0,   monCoarse: 0,   full: 8, every: 1 },
  medium: { name: 'Medium', pr: 1.5, aa: true,  shadows: false, heroCoarse: 2.5, monCoarse: 0,   full: 4, every: 2 },
  low:    { name: 'Low',    pr: 1,   aa: false, shadows: false, heroCoarse: 4,   monCoarse: 2.4, full: 2, every: 3 }
};
// where the companions stand, relative to the hero (world units; x towards the monster, z towards the camera): two rows
// of four spots, the front row between the monster and the back row, the back row staggered into the front row's gaps
// (slot 1 nearest the camera, then 0, 3, 2: the deeper a spot, the nearer the monster, so the perspective does not
// line a deep figure up behind a near one; the back row stands well behind, its four spread as wide as the front's)
const FORM_FRONT = [[-0.62, -0.38], [-0.72, 0.22], [-0.4, -1.45], [-0.5, -0.92]];
const FORM_BACK = [[-1.56, -0.4], [-1.7, 0.05], [-1.34, -1.3], [-1.45, -0.85]];
// each companion's row (0 front, 1 back) and slot when setParty gives none
const ROW0 = { fighter: [0, 0], rogue: [0, 1], barbarian: [0, 2], paladin: [0, 3], cleric: [1, 0], ranger: [1, 1], wizard: [1, 2], warlock: [1, 3] };
const WALK_V = 1.6; // how fast a companion walks to a new spot (units/s)
const HERO_Z = 0.25; // the hero stands a little in front of everyone
// the blow each companion strikes with ('attack' is a bow for the ranger)
const CLIP = { ranger: 'attack', wizard: 'cast', warlock: 'cast', cleric: 'cast' };
// the region's light: [hemi sky, hemi ground, hemi intensity], [key colour, intensity], [rim colour, intensity], torch
const BIOME_LIGHT = {
  dungeon:   { hemi: [0xd8dcea, 0x2a2018, 0.62], key: [0xffd6a0, 1.3],  rim: [0x9fb4ff, 0.9],  torch: 1.3 },
  beast:     { hemi: [0xd6ead0, 0x1e2a16, 0.72], key: [0xfff0c8, 1.3],  rim: [0xa8d8a0, 0.85], torch: 0.3 },
  swamp:     { hemi: [0xcadcb8, 0x1a2214, 0.66], key: [0xeef2c0, 1.15], rim: [0x88c8a0, 0.95], torch: 0.3 },
  desert:    { hemi: [0xfff0d8, 0x3a2a18, 0.85], key: [0xffdca0, 1.5],  rim: [0xffc890, 0.7],  torch: 0.5 },
  tundra:    { hemi: [0xe2f0ff, 0x2c3446, 0.9],  key: [0xeef6ff, 1.3],  rim: [0xa8d4ff, 1.1],  torch: 0.2 },
  sea:       { hemi: [0xc8e6f0, 0x102028, 0.75], key: [0xd8f2ff, 1.2],  rim: [0x70d8d8, 1.0],  torch: 0.2 },
  human:     { hemi: [0xe2ded2, 0x282018, 0.7],  key: [0xffe0b0, 1.35], rim: [0x9fb4ff, 0.9],  torch: 0.9 },
  cultist:   { hemi: [0xccd2ea, 0x181828, 0.62], key: [0xdcd0ff, 1.15], rim: [0x70e0c8, 1.1],  torch: 0.6 },
  construct: { hemi: [0xe4d6c6, 0x302010, 0.66], key: [0xffcc98, 1.3],  rim: [0xffa060, 0.85], torch: 1.2 },
  undead:    { hemi: [0xccccE4, 0x181020, 0.58], key: [0xccd4ff, 1.1],  rim: [0xb48cff, 1.1],  torch: 0.5 }
};
const FOV = 30, TILT = 15 * Math.PI / 180; // vertical field of view; how far down the camera looks at the battle line
const FACE = 0.42;                          // figures turn this far (radians) towards the camera: a three-quarter view
const A_HERO = 0.39, A_MON = 0.73;          // where the hero's feet and the monster's middle stand, fraction of the width
const REST = 0.06;                          // a breath between two blows of the same figure

function available() {
  try { return typeof window.DC3D !== 'undefined' && typeof window.THREE !== 'undefined' && window.DC3D.supported(); } catch (e) { return false; }
}

function create(o) {
  if (!available()) return null;
  o = o || {};
  const T3 = window.THREE, D3 = window.DC3D;
  let Q = QUALITY[o.quality] || QUALITY.medium, qName = QUALITY[o.quality] ? o.quality : 'medium';
  const heroClass = o.heroClass || 'Hero';
  const scene = new T3.Scene();
  const world = new T3.Group(); world.name = 'idle:world'; scene.add(world);
  const cam = new T3.PerspectiveCamera(FOV, 1, 0.3, 80);
  const L = D3.lights(scene, 'dungeon');
  const target = new T3.Object3D(); scene.add(target); L.key.target = target;
  const keyDir = new T3.Vector3(0.35, 1.0, 0.85).normalize();
  // (High) the shadows come from a light of their own, nearly overhead, that adds no light: the key comes from the
  // camera's side and would hide every shadow behind the figure that casts it. The ground only catches shadows.
  const sun = new T3.DirectionalLight(0xffffff, 0); sun.target = target; scene.add(sun);
  const sunDir = new T3.Vector3(0.28, 1.0, 0.32).normalize();
  let ground = null; // the shadow catcher (High only; hidden while the scenery's own floor catches the shadows)
  // the region's place: its pooled lights and fog go in now, before any figure's shaders are built for this scene
  const SC = window.DCScenery3D ? window.DCScenery3D.create({ scene, quality: qName }) : null;
  let opaque = false, glow = null, ering = null; // glow: the boss's smouldering floor, ering: the elite's ring (drawn in 3D while opaque)
  const scView = { camera: cam, D0: 0, e: 0, cx: 0 }; // (the camera fit the scenery reads each frame: one object, reused)
  // the floor's rings (level up, ascend) while the place is opaque: one mesh of up to RING_N bands in vertex colours, always in the
  // scene (drawn empty until wanted, so its shader is built with the first frame, not at the first level up)
  const RING_N = 4, RING_SEG = 64, ringCol = new T3.Color();
  const ringGeo = new T3.BufferGeometry();
  { const nv = RING_N * (RING_SEG + 1) * 2, idx = [];
    ringGeo.setAttribute('position', new T3.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(T3.DynamicDrawUsage));
    ringGeo.setAttribute('color', new T3.BufferAttribute(new Float32Array(nv * 4), 4).setUsage(T3.DynamicDrawUsage));
    for (let i = 0; i < RING_N; i++) for (let s = 0; s < RING_SEG; s++) { const v = (i * (RING_SEG + 1) + s) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    ringGeo.setIndex(idx); ringGeo.setDrawRange(0, 0); }
  const rings = new T3.Mesh(ringGeo, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: T3.DoubleSide }));
  rings.frustumCulled = false; rings.renderOrder = 1; rings.name = 'idle:floorRings'; scene.add(rings);
  let R = null, canvas = null, lost = false, disposed = false;
  let lay = { w: 0, h: 0, groundY: 0, plateBottom: 0 };
  let k = 0, kT = 0, Tm = 0, frameNo = 0, biome = null, enraged = false, shake = 0;
  let hero = null, mon = null, heroDown = false; const party = new Map(), corpses = [], pool = [];
  // companions asked for while the hero or the monster is still being built wait here (their paintings stand in):
  // figures build one at a time, and eight companions queued ahead of the foe kept it a painting for seconds
  const waiting = new Map(); // id -> {cls, at: Tm when asked, walk}
  const HOLD = 2.5;          // the longest a companion waits (a foe killed before it is built must not hold them for ever)
  // each companion's place in the formation: id -> [row, slot] (from setParty, else ROW0)
  const spots = new Map();
  let calm = o.calm != null ? !!o.calm : (() => { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } })();
  // the skill effects (fx3d.js): one manager for the scene's life, its shaders compiled with the renderer
  let FX = null;
  function makeFx() {
    if (FX || !window.DCFx3D || !R) return;
    try { FX = window.DCFx3D.create({ scene, camera: cam, renderer: R, quality: qName, calm }); } catch (e) { console.warn('fx3d: ' + (e && e.message || e)); FX = null; }
  }
  function rowOf(id) { const s = spots.get(id) || ROW0[id]; return s || [1, 0]; }
  function posOf(id) { const s = rowOf(id), t = s[0] ? FORM_BACK : FORM_FRONT, p = t[Math.max(0, Math.min(t.length - 1, s[1] | 0))]; return p || [-1, 0]; }
  const cpu = { n: 0, sum: 0, max: 0 };

  // ---------------------------------------------------------- renderer
  function makeRenderer() {
    canvas = document.createElement('canvas'); canvas.className = 'scene3d'; canvas.setAttribute('aria-hidden', 'true');
    if (o.under && o.under.parentNode) o.under.parentNode.insertBefore(canvas, o.under.nextSibling);
    try {
      R = D3.renderer({ canvas, alpha: true, antialias: Q.aa, shadows: Q.shadows, pixelRatio: prNow() });
    } catch (e) { R = null; }
    if (!R) { canvas.remove(); canvas = null; return false; }
    R.setClearColor(0x000000, 0); opaque = false;
    // the floor is a painting, so nothing hides what sinks below it: a figure rising from the ground
    // (spawn) or a body settling into it would show under the battle line. Clip everything at y = 0.
    // (While the scenery's own floor is drawn it hides them itself: the plane is moved far below, never
    // taken away - one plane fewer would rebuild every shader.)
    R.clippingPlanes = [new T3.Plane(new T3.Vector3(0, 1, 0), 0.004)];
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    lay.rw = lay.rh = 0;
    return true;
  }
  function dropRenderer() {
    if (!R) return;
    canvas.removeEventListener('webglcontextlost', onLost, false);
    canvas.removeEventListener('webglcontextrestored', onRestored, false);
    try { R.dispose(); } catch (e) { /* ignore */ }
    try { if (!lost) R.forceContextLoss(); } catch (e) { /* ignore */ }
    canvas.remove(); R = null; canvas = null;
  }
  function onLost(e) { e.preventDefault(); if (lost) return; lost = true; if (o.onLost) o.onLost(); }
  function onRestored() { lost = false; if (o.onRestored) o.onRestored(); }
  function prNow() { return Math.max(1, Math.min(Q.pr, window.devicePixelRatio || 1)); }
  function setShadows() {
    // A light only darkens a ShadowMaterial in proportion to its intensity, so
    // the shadow caster needs some real light (a soft overhead fill, High only).
    sun.castShadow = !!Q.shadows; sun.intensity = Q.shadows ? 0.6 : 0;
    if (Q.shadows) {
      const s = sun.shadow, ms = SC ? 2048 : 1024; s.mapSize.set(ms, ms); s.bias = -0.0015; s.normalBias = 0.02; s.radius = 3;
      if (s.map) { s.map.dispose(); s.map = null; }
      if (!ground) { ground = D3.ground({ radius: 9, shadowOnly: true }); ground.material.opacity = 0.75; ground.position.y = 0.002; scene.add(ground); }
    } else if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.dispose(); ground = null; }
    const all = figs(); for (const f of all) blobFor(f);
  }
  if (!makeRenderer()) { if (SC) SC.dispose(); L.dispose(); return null; }
  makeFx();

  // ---------------------------------------------------------- figures
  function figs() { const a = []; if (hero) a.push(hero); for (const f of party.values()) a.push(f); if (mon) a.push(mon); for (const c of corpses) a.push(c); return a; }
  function coarseFor(kind) { const c = kind === 'mon' ? Q.monCoarse : Q.heroCoarse; return c >= 1 ? c : 0; }
  function mkFig(kind, id, what, extra) {
    const opts = Object.assign({}, extra || {}); const cz = coarseFor(kind); if (cz) opts.coarse = cz;
    const h = kind === 'mon' ? D3.creature(what, opts) : D3.hero(what, opts);
    if (!h) return null;
    const f = { kind, id, what, h, coarse: cz, ready: false, born: Tm, busyTo: 0, hitAt: 0, flashAt: -9, slide: 0, x: 0, z: 0, blob: null, dead: false, upd: 0 };
    h.object3D.rotation.y = kind === 'mon' ? -Math.PI / 2 + FACE : Math.PI / 2 - FACE;
    world.add(h.object3D);
    h.ready.then(() => { if (f.dead) return; f.ready = !h.failed && h.height > 0; blobFor(f); if (f.onReady) { const fn = f.onReady; f.onReady = null; fn(); } });
    return f;
  }
  function blobFor(f) {
    const want = !Q.shadows && f.h.height > 0 && !f.dead;
    if (want && !f.blob) { f.blob = D3.blob(Math.max(0.18, Math.min(1.1, f.h.radius * 0.85))); f.h.object3D.add(f.blob); }
    else if (!want && f.blob) { f.h.object3D.remove(f.blob); f.blob.geometry.dispose(); f.blob = null; }
    if (f.blob) f.blob.visible = f.h.state !== 'gone' && f.h.state !== 'fade';
  }
  function dropFig(f) {
    if (!f || f.dead) return; f.dead = true;
    if (f.blob) { f.h.object3D.remove(f.blob); f.blob.geometry.dispose(); f.blob = null; }
    try { f.h.dispose(); } catch (e) { /* ignore */ }
  }
  // a floor boss: DC3D's own 1.2x, and a little more here, so even a low beast of a boss towers over a plain one
  function bossOpts(spec) { return spec.boss ? { boss: true, scale: 1.25 } : spec.scale ? { boss: false, scale: spec.scale } : { boss: false }; }
  function visibleNow(f) { return f && f.h.height > 0 && f.h.state !== 'gone'; }

  function ensureHero() { if (!hero) hero = mkFig('hero', 'hero', heroClass); }
  function building(f) { return !!f && !f.ready && !f.dead && !f.h.failed; }
  function startParty() {
    if (!waiting.size) return;
    // hold them while the hero or the foe builds; at the very start, also a moment for the first foe to be asked for
    const hold = building(hero) || building(mon) || (!mon && Tm < 1.2);
    for (const [id, w] of waiting) {
      if (hold && Tm - w.at < HOLD) continue;
      waiting.delete(id);
      const f = mkFig('party', id, w.cls); if (!f) continue;
      const fm = posOf(id); f.x = fm[0]; f.z = fm[1]; f.slide = w.walk ? 1 : 0;
      party.set(id, f);
    }
  }
  // a companion whose spot changed walks there, facing the way it goes, then turns back to the foe (a blow asked for on
  // the way is struck facing the foe, still moving); not built yet, out of sight or calm: it is there at once
  const FACE_PARTY = Math.PI / 2 - FACE;
  function stride(f, dt) {
    const p = posOf(f.id), h = f.h, dx = p[0] - f.x, dz = p[1] - f.z, d = Math.hypot(dx, dz);
    if (d > 1e-4) {
      if (calm || !f.ready || !visibleNow(f)) { f.x = p[0]; f.z = p[1]; }
      else {
        const s = Math.min(d, WALK_V * Math.min(dt, 0.1)); f.x += dx / d * s; f.z += dz / d * s; f.dir = Math.atan2(dx, dz);
        if (s < d) { f.walking = true; if (h.loop !== 'walk') h.play('walk'); }
      }
    }
    if (f.walking && Math.hypot(p[0] - f.x, p[1] - f.z) <= 1e-4) { f.walking = false; if (!(f.slide > 0)) h.play('idle'); }
    const r = h.object3D.rotation, st = h.state, want = f.walking && st !== 'attack' && st !== 'cast' ? f.dir : FACE_PARTY;
    if (calm) { r.y = want; return; }
    const da = Math.atan2(Math.sin(want - r.y), Math.cos(want - r.y));
    if (Math.abs(da) > 1e-3) r.y += da * (1 - Math.exp(-dt * 10)); else r.y = want;
  }
  ensureHero();

  // ---------------------------------------------------------- the camera fit
  // Hero feet at (A_HERO*w, groundY), the monster's middle at A_MON*w, a level camera looking TILT down at the
  // battle line through a lens shifted so the horizon sits where that tilt puts it. k = pixels per unit at the
  // battle line: the largest that keeps everything inside the canvas and under the nameplate.
  function camFor(kk) {
    const w = lay.w, h = lay.h, f = (h / 2) / Math.tan(FOV * Math.PI / 360), yH = lay.groundY - f * Math.tan(TILT);
    return { f, yH, D0: f / kk, e: (lay.groundY - yH) / kk, cx: -(A_HERO * w - w / 2) / kk, w, h };
  }
  function proj(c, x, y, z) { const d = c.D0 - z; return [c.w / 2 + (x - c.cx) * c.f / d, c.yH + (c.e - y) * c.f / d]; }
  function monX(kk) { return (A_MON - A_HERO) * lay.w / kk; }
  function extentsOk(kk) {
    const c = camFor(kk), top = Math.max(6, lay.plateBottom + 6), w = lay.w, hh = lay.h;
    const chk = (x, z, H, r) => { const a = proj(c, x - r, 0, z), b = proj(c, x + r, H, z), fl = proj(c, x, 0, z + r * 0.6);
      return a[0] >= 4 && b[0] <= w - 4 && b[1] >= top && fl[1] <= hh - 2; };
    const hH = hero && hero.h.height > 0 ? hero.h.height : 0.86;
    if (!chk(0, HERO_Z, hH, 0.3)) return false;
    for (const f of party.values()) { const H = f.h.height > 0 ? f.h.height : 0.86, fm = posOf(f.id); if (!chk(f.x, f.z, H, 0.28) || !chk(fm[0], fm[1], H, 0.28)) return false; }
    for (const id of waiting.keys()) { const fm = posOf(id); if (!chk(fm[0], fm[1], 0.86, 0.28)) return false; }
    const m = monDims(); const mx = monX(kk);
    if (!chk(mx, 0, m.H, m.r)) return false;
    if (mx - m.r < 0.42) return false; // keeps clear of the hero
    return true;
  }
  function monDims() {
    if (!mon) return { H: 0.8, r: 0.35 };
    const h = mon.h; if (h.height > 0) return { H: h.height * (h.object3D.scale.y || 1), r: Math.max(0.15, h.radius * 0.92 * (h.object3D.scale.x || 1)) };
    const sz = ((mon.what && mon.what.sizeK) || 1) * (mon.spec && mon.spec.boss ? 1.25 : (mon.spec && mon.spec.scale) || 1); return { H: 0.74 * sz, r: 0.3 * sz }; // (not built yet: the boss's extra scale counts too)
  }
  function fit() {
    if (!(lay.w > 10 && lay.h > 10)) return;
    let lo = 18, hi = Math.max(lo + 1, lay.h * 0.36 / 0.86);
    if (extentsOk(hi)) { kT = hi; return; }
    if (!extentsOk(lo)) { kT = lo; return; }
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (extentsOk(m)) lo = m; else hi = m; }
    kT = lo;
  }

  // ---------------------------------------------------------- the API
  const S = {
    get quality() { return qName; },
    QUALITY,
    setQuality(q) {
      if (!QUALITY[q] || disposed) return;
      const old = Q; Q = QUALITY[q]; qName = q;
      if (old.aa !== Q.aa || old.shadows !== Q.shadows || old.pr !== Q.pr) {
        dropRenderer(); if (!makeRenderer()) { if (o.onLost) o.onLost(); return; }
        if (FX) FX.warm(R); // (its meshes and materials stay: the new renderer only needs their programs)
      }
      setShadows(); if (SC) SC.setQuality(q);
      if (FX) FX.setQuality(q); else makeFx();
      // figures cut at another detail are built again (their copies swap in when ready). They build one at a time in
      // the order asked for: the monster, the hero, then the companions.
      if (old.monCoarse !== Q.monCoarse) {
        for (const f of pool) dropFig(f); pool.length = 0;
        if (mon) { const sp = mon.spec; dropFig(mon); mon = null; S.setMonster(sp, false); }
      }
      if (old.heroCoarse !== Q.heroCoarse) {
        if (hero) { dropFig(hero); hero = null; } ensureHero(); if (heroDown) S.heroDeath();
        for (const [id, f] of party) { dropFig(f); const n = mkFig('party', id, f.what); n.x = f.x; n.z = f.z; n.h.object3D.rotation.y = f.h.object3D.rotation.y; party.set(id, n); }
      }
    },
    layout(l) { lay.w = l.w; lay.h = l.h; lay.groundY = l.groundY; lay.plateBottom = l.plateBottom || 0; },
    setBiome(key) {
      if (key === biome) return; biome = key; const B = BIOME_LIGHT[key] || BIOME_LIGHT.dungeon;
      L.hemi.color.setHex(B.hemi[0]); L.hemi.groundColor.setHex(B.hemi[1]); L.hemi.intensity = B.hemi[2];
      L.key.color.setHex(B.key[0]); L.key.intensity = B.key[1]; L.rim.color.setHex(B.rim[0]); L.rim.intensity = B.rim[1];
      if (L.torch) { L.torch.intensity = B.torch; L.torch.visible = B.torch > 0.05; }
      if (SC) SC.setRegion(key);
    },
    setParty(list) {
      const want = new Set(list.map(p => p.id));
      for (const [id, f] of party) if (!want.has(id)) { dropFig(f); party.delete(id); }
      for (const id of [...waiting.keys()]) if (!want.has(id)) waiting.delete(id);
      for (const id of [...spots.keys()]) if (!want.has(id)) spots.delete(id);
      // the row and slot (a member on screen whose spot changes walks there in frame())
      for (const p of list) { if (p.row != null && p.slot != null) spots.set(p.id, [p.row ? 1 : 0, Math.max(0, Math.min(3, p.slot | 0))]); else spots.delete(p.id); }
      for (const p of list) if (!party.has(p.id) && !waiting.has(p.id)) waiting.set(p.id, { cls: p.cls, at: Tm, walk: frameNo > 2 });
      startParty();
    },
    setMonster(spec, fresh) {
      if (mon && spec && mon.spec && mon.spec.key === spec.key && !mon.dying) return;
      if (mon) { const old = mon; mon = null; dropFig(old); }
      if (!spec) return;
      // a copy of the same creature waiting in the pool: a spare made beforehand, or a corpse back from the floor
      let f = null;
      for (let i = pool.length - 1; i >= 0; i--) if (pool[i].spec.key === spec.key) { f = pool.splice(i, 1)[0]; break; }
      for (const p of pool.splice(0)) dropFig(p); // anything else pooled is another depth's
      if (f) {
        if (f.used) f.h.reset(); // (its template is cached: the fresh copy stands at once)
        f.dying = false; f.dieAt = 0; f.fadeAt = 0; f.fellAt = 0; f.busyTo = 0; f.hitAt = 0; f.flashAt = -9; f.born = Tm; f.gone = false;
        f.h.object3D.visible = true; f.h.object3D.position.set(0, 0, 0); world.add(f.h.object3D);
        f.ready = f.h.height > 0 && !f.h.failed; blobFor(f);
      } else f = mkFig('mon', 'mon', spec.entry, bossOpts(spec));
      if (!f) return;
      f.spec = spec; f.used = true; mon = f; f.enr = false;
      if (fresh) {
        const rise = () => { if (mon !== f || Tm - f.born > 1.5) return; f.busyTo = Tm + f.h.play('spawn'); };
        if (f.ready) rise(); else f.onReady = rise;
      }
      // one spare copy, built now, so the next of its kind stands up the moment it spawns
      if (!pool.some(p => p.spec.key === spec.key)) { const sp = mkFig('mon', 'mon', spec.entry, bossOpts(spec)); if (sp) { sp.spec = spec; world.remove(sp.h.object3D); pool.push(sp); } }
    },
    killMonster(delay, opt) {
      const f = mon; mon = null; if (!f) return;
      f.dying = true; f.dieAt = Tm + Math.max(0, delay || 0); f.dieOpt = opt || {}; f.corpseX = f.h.object3D.position.x;
      corpses.push(f);
      while (corpses.length > 2) dropFig(corpses.shift());
    },
    attack(who, kind) {
      const f = who === 'mon' ? mon : who === 'hero' ? hero : party.get(who);
      if (!f || !f.ready || f.dying || f.slide > 0.5) return 0;
      const st = f.h.state; if (st === 'death' || st === 'dead' || st === 'gone' || st === 'fade') return 0;
      if (Tm < f.busyTo) { const left = f.hitAt - Tm; return left > 0 ? left : 0; }
      let clip = 'attack';
      if (who === 'mon') clip = kind === 'breath' ? 'breath' : kind === 'spell' ? 'cast' : 'attack';
      else if (CLIP[who]) clip = CLIP[who];
      const an = f.h.anims || [];
      if (an.indexOf(clip) < 0) clip = clip === 'breath' && an.indexOf('cast') >= 0 ? 'cast' : 'attack';
      const d = f.h.play(clip), ht = f.h.hitTime(clip);
      f.busyTo = Tm + d + REST; f.hitAt = Tm + ht;
      return ht;
    },
    hurt(who, strength) {
      const f = who === 'mon' ? mon : who === 'hero' ? hero : party.get(who);
      if (!f || !f.ready || f.dying || Tm - f.flashAt < 0.5) return;
      const st = f.h.state; if (st === 'death' || st === 'dead' || st === 'gone' || st === 'spawn') return;
      f.flashAt = Tm; f.h.play('hurt', { strength: strength == null ? 1 : strength });
    },
    get downed() { return heroDown; },   // the hero lies dead in the scene
    heroDeath() {
      heroDown = true; if (!hero) return; hero.slide = 0;
      const fall = () => { if (heroDown && hero) { hero.h.play('death', { dmg: 5, maxHp: 10 }); hero.busyTo = Tm + 1e9; } };
      if (hero.ready) fall(); else hero.onReady = fall;
    },
    // o.inPlace (Resurrection): stands up where he fell, arms raised, without the climb out of the floor
    heroRevive(o) { heroDown = false; if (!hero) return; hero.onReady = null; hero.h.reset(); hero.busyTo = Tm + hero.h.play(o && o.inPlace ? 'cast' : 'spawn'); blobFor(hero); },
    walkIn() { if (hero && !heroDown) hero.slide = 1; for (const f of party.values()) f.slide = 1; },
    get calm() { return calm; }, set calm(b) { b = !!b; if (calm === b) return; calm = b; if (FX) FX.setCalm(b); if (SC && SC.setCalm) SC.setCalm(b); },
    // the region's standing hazard as weather in the scenery: 0 none, 1 its own look, more in later cycles (up to ~1.75)
    get hazard() { return SC && SC.setHazard ? SC.hazard : 0; }, set hazard(v) { if (SC && SC.setHazard && SC.hazard !== v) SC.setHazard(v); },   // reduced motion: companions change spots at once, effects are plain flashes
    get fx() { return FX; },
    cast(kind, from, to, opts) {
      if (!FX || disposed || lost) return null;
      const a = figFor(from), b = to == null ? null : figFor(to);
      if (!a || (to != null && !b)) return null;
      return FX.cast(kind, a.h, b ? b.h : null, opts);
    },
    fxStop(who, kind) { const f = figFor(who, true); if (FX && f) FX.stop(f.h, kind); },
    fxHit(who, from) { const f = figFor(who), g = from ? figFor(from) : null; if (FX && f) FX.hit(f.h, g ? g.h : null); },
    cheer() { const f = hero; if (f && f.ready && Tm >= f.busyTo && f.h.state !== 'dead') { const d = f.h.play('cast'); f.busyTo = Tm + d; } },
    setEnraged(b) { b = !!b; if (mon && mon.enr !== b) { mon.enr = b; mon.h.setEnraged(b); } },
    shake(px) { shake = Math.max(shake, px); },
    anchor(who) {
      const f = who === 'mon' ? (mon || null) : who === 'hero' ? hero : party.get(who);
      if (!f || !k) return null;
      return anchorOf(f);
    },
    corpseAnchor() { const f = corpses[corpses.length - 1]; return f && k ? anchorOf(f) : null; },
    pending() {
      const out = []; if (!k) return out;
      for (const f of figs()) if (!(f.h.height > 0) && !f.dying && !f.dead) { const a = anchorOf(f); out.push({ who: f.kind === 'party' ? f.id : f.kind, what: f.what, x: a.x, y: a.y, size: a.size }); }
      const c = camFor(k);
      for (const [id, w] of waiting) { if (w.walk) continue; // (a new hire walks in once built: no painting stands there first)
        const fm = posOf(id), a = proj(c, fm[0], 0, fm[1]), b = proj(c, fm[0], 0.86, fm[1]); out.push({ who: id, what: w.cls, x: a[0], y: a[1], size: Math.max(4, a[1] - b[1]) }); }
      return out;
    },
    busy() { return building(hero) || building(mon); },
    frame(dt, visible) {
      if (disposed || lost || !R) return false;
      Tm += dt; frameNo++;
      startParty();
      if (!(lay.w > 10 && lay.h > 10)) return false;
      // canvas size
      const pr = prNow(), rw = Math.round(lay.w * pr), rh = Math.round(lay.h * pr);
      if (lay.rw !== rw || lay.rh !== rh) { lay.rw = rw; lay.rh = rh; R.setPixelRatio(pr); R.setSize(lay.w, lay.h, false); }
      const t0 = performance.now();
      // the camera scale, eased so a new monster or a new companion never makes the party jump
      if ((frameNo & 7) === 1 || !k) fit();
      if (!k) k = kT || 120; else k += (kT - k) * (1 - Math.exp(-dt * 3.2));
      // where everyone stands
      const mx = monX(k);
      const place = (f, x, z) => {
        if (f.slide > 0) { f.slide = Math.max(0, f.slide - dt / 0.9); if (f.h.loop !== 'walk' && f.slide > 0) f.h.play('walk'); if (f.slide === 0 && !f.walking) f.h.play('idle'); }
        f.h.object3D.position.set(x - f.slide * f.slide * 0.7, 0, z);
      };
      if (hero) place(hero, 0, HERO_Z);
      for (const f of party.values()) { stride(f, dt); place(f, f.x, f.z); }
      if (mon) mon.h.object3D.position.set(mx, 0, 0);
      // corpses: fall when their last blow lands, fade, then wait in the pool for the next of their kind
      for (let i = corpses.length - 1; i >= 0; i--) {
        const f = corpses[i], h = f.h;
        if (f.dieAt && Tm >= f.dieAt) {
          f.dieAt = 0;
          if (!visibleNow(f) || h.state === 'spawn' || Tm - f.born < 0.5) { f.fadeAt = Tm; }   // never seen standing: no fall, just go
          else { h.play('death', { dmg: f.dieOpt.boss ? 9 : 5 + Math.random() * 2, maxHp: 10, from: f.dieOpt.from || [0, -1] }); f.fadeAt = Tm + 1.15; f.fellAt = Tm; }   // (thrown back, away from the camera)
        }
        if (f.fellAt) {
          // the body slides back out of the way, and goes early once the next foe is rising where it fell
          const u = Math.min(1, (Tm - f.fellAt) / 0.8), e = u * (2 - u), o3 = h.object3D.position;
          o3.x = f.corpseX + 0.45 * e; o3.z = -0.55 * e;
          if (f.fadeAt && mon && mon !== f && mon.born > f.fellAt - 0.05 && !mon.dying) f.fadeAt = Math.min(f.fadeAt, Math.max(f.fellAt + 0.5, Tm + 0.25));
        }
        if (f.fadeAt && Tm >= f.fadeAt) { f.fadeAt = 0; if (h.state === 'dead' || h.state === 'death') h.play('fade'); else { h.object3D.visible = false; f.gone = true; } }
        if (h.state === 'gone' || f.gone) {
          corpses.splice(i, 1);
          if (!f.dead && f.spec && !f.gone && mon && mon.spec.key === f.spec.key && pool.length < 2) { pool.push(f); world.remove(h.object3D); }
          else dropFig(f);
        }
      }
      // animate: the hero, the monster and the first companions every frame, the rest every few
      let n = 0; const every = Q.every;
      for (const f of figs()) {
        if (f.kind === 'party') { n++; if (n > Q.full && every > 1) { f.upd += dt; if ((frameNo + n) % every) continue; f.h.update(f.upd); f.upd = 0; continue; } }
        f.h.update(dt);
        if (f.blob) f.blob.visible = f.h.state !== 'gone' && f.h.state !== 'fade';
      }
      // camera
      const c = camFor(k);
      let sx = 0, sy = 0; if (shake > 0.2) { sx = (Math.random() * 2 - 1) * shake; sy = (Math.random() * 2 - 1) * shake; } shake *= Math.exp(-dt * 14);
      cam.aspect = lay.w / lay.h; cam.fov = FOV; cam.updateProjectionMatrix();
      cam.position.set(c.cx - sx / k, c.e + sy / k, c.D0); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld(true);
      const P = cam.projectionMatrix.elements; P[9] = -(1 - 2 * c.yH / lay.h); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      cam.userData.c = c;
      // the key light (and its shadow) follows the middle of the battle
      const mid = (mx - 2.2) / 2; target.position.set(mid, 0, 0); target.updateMatrixWorld();
      L.key.position.copy(keyDir).multiplyScalar(8).add(target.position);
      sun.position.copy(sunDir).multiplyScalar(8).add(target.position);
      // the scenery: a slice of its build, its animations, its air; opaque once it is up
      if (SC) {
        scView.D0 = c.D0; scView.e = c.e; scView.cx = c.cx; SC.frame(dt, scView, R);
        const op = SC.ready;
        if (op !== opaque) { opaque = op; R.setClearColor(0x000000, op ? 1 : 0); R.clippingPlanes[0].constant = op ? 1000 : 0.004; if (!op) ringGeo.setDrawRange(0, 0); if (FX) FX.warm(R); }
        scene.background = op ? SC.background : null;
        if (ground) ground.visible = !op;
        const far = op ? Math.max(80, c.D0 + 70) : 80; if (cam.far !== far) { cam.far = far; cam.updateProjectionMatrix(); P[9] = -(1 - 2 * c.yH / lay.h); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
        bossGlow(op, mx); eliteRing(op, mx);
      }
      if (Q.shadows) { const sc = sun.shadow.camera, Rr = Math.max(opaque ? 7 : 3, (mx + 2.6) / 2 + 1); sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 0.5; sc.far = 20; sc.updateProjectionMatrix(); if (ground) ground.position.x = mid; }
      if (L.torch) L.torch.position.set(-1.8, 1.6, 1.4);
      // the skill effects: after the camera and the figures are placed, before the render (ribbons face the camera)
      if (FX) FX.update(dt);
      if (visible !== false) {
        // (the context can go before its 'lost' event arrives: never draw on a dead one)
        if (R.getContext().isContextLost()) { lost = true; if (o.onLost) o.onLost(); return false; }
        R.render(scene, cam);
      }
      const cost = performance.now() - t0; cpu.n++; cpu.sum += cost; if (cost > cpu.max) cpu.max = cost;
      return visible !== false;
    },
    get opaque() { return opaque; },
    get scenery() { return SC; },
    floorRings(list) {
      const n = opaque && hero ? Math.min(RING_N, list ? list.length : 0) : 0;
      const p = hero ? hero.h.object3D.position : null, H = hero && hero.h.height > 0 ? hero.h.height * (hero.h.object3D.scale.y || 1) : 0.86;
      const P = ringGeo.attributes.position, C = ringGeo.attributes.color;
      for (let i = 0; i < n; i++) {
        const r = list[i], R0 = Math.max(0.02, H / 0.9 * r.k), W = Math.min(R0, Math.max(0.014, H * 0.04 * r.w)), Ri = R0 - W;
        ringCol.set(r.col || '#ffffff');
        for (let s = 0; s <= RING_SEG; s++) {
          const a = s / RING_SEG * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), v = (i * (RING_SEG + 1) + s) * 2;
          P.setXYZ(v, p.x + c * Ri, 0.012, p.z + sn * Ri); P.setXYZ(v + 1, p.x + c * R0, 0.012, p.z + sn * R0);
          C.setXYZW(v, ringCol.r, ringCol.g, ringCol.b, r.a); C.setXYZW(v + 1, ringCol.r, ringCol.g, ringCol.b, r.a);
        }
      }
      if (n) { P.needsUpdate = true; C.needsUpdate = true; }
      ringGeo.setDrawRange(0, n * RING_SEG * 6);
    },
    info() {
      const ri = R ? R.info : null;
      return { scenery: SC ? SC.info() : null,
        quality: qName, settings: Object.assign({}, Q), k: +k.toFixed(1), kTarget: +kT.toFixed(1), lost,
        figures: figs().map(f => ({ kind: f.kind, id: f.id, name: f.h.name, state: f.h.state, ready: f.ready, model: f.h.model, kit: f.h.kit, height: +f.h.height.toFixed(2), coarse: f.coarse, tris: f.h.tris().triangles, dying: !!f.dying })),
        pool: pool.length, corpses: corpses.length, waiting: [...waiting.keys()],
        party: [...party.values()].map(f => { const s = rowOf(f.id), p = posOf(f.id); return { id: f.id, row: s[0], slot: s[1], x: +f.x.toFixed(3), z: +f.z.toFixed(3), tx: p[0], tz: p[1], walking: !!f.walking }; }),
        renderer: ri ? { calls: ri.render.calls, triangles: ri.render.triangles, geometries: ri.memory.geometries, textures: ri.memory.textures, programs: ri.programs ? ri.programs.length : 0 } : null,
        pixelRatio: R ? R.getPixelRatio() : 0, cpu: { frames: cpu.n, avgMs: cpu.n ? +(cpu.sum / cpu.n).toFixed(2) : 0, maxMs: +cpu.max.toFixed(1) },
        fx: FX ? FX.info() : null
      };
    },
    resetCpu() { cpu.n = 0; cpu.sum = 0; cpu.max = 0; },
    get renderer() { return R; }, get camera() { return cam; }, get scene() { return scene; },
    get canvas() { return canvas; },
    dispose() {
      if (disposed) return; disposed = true;
      for (const f of figs()) dropFig(f); for (const f of pool) dropFig(f); pool.length = 0; corpses.length = 0; party.clear(); waiting.clear(); hero = mon = null;
      if (ground) { ground.geometry.dispose(); ground.material.dispose(); ground = null; }
      if (sun.shadow && sun.shadow.map) sun.shadow.map.dispose(); scene.remove(sun);
      if (glow) { scene.remove(glow); glow.geometry.dispose(); glow.material.map.dispose(); glow.material.dispose(); glow = null; }
      if (ering) { scene.remove(ering); ering.geometry.dispose(); ering.material.map.dispose(); ering.material.dispose(); ering = null; }
      scene.remove(rings); ringGeo.dispose(); rings.material.dispose();
      if (FX) { FX.dispose(); FX = null; }
      if (SC) SC.dispose();
      L.dispose(); dropRenderer();
    }
  };
  // a floor boss stands in a smouldering glow (ui.js paints it on the backdrop; on the opaque scenery it is drawn here, on the floor)
  function bossGlow(op, mx) {
    const want = op && mon && mon.spec && mon.spec.boss && !mon.dying;
    if (want && !glow) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      const geo = new T3.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
      glow = new T3.Mesh(geo, new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(c), color: 0xff5a3c, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, fog: false }));
      glow.renderOrder = 1; glow.name = 'idle:bossGlow'; scene.add(glow);
    }
    if (!glow) return;
    glow.visible = !!want; if (!want) return;
    const r = Math.max(0.8, monDims().H) * 1.5; glow.scale.set(r, 1, r); glow.position.set(mx, 0.012, 0);
    glow.material.opacity = 0.34 + Math.sin(Tm * 3) * 0.08;
  }
  // an elite stands in a coloured ring (spec.ring), on the floor once the place is up
  function eliteRing(op, mx) {
    const col = op && mon && mon.spec && !mon.spec.boss && !mon.dying ? mon.spec.ring : null;
    if (col && !ering) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const g = x.createRadialGradient(64, 64, 30, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.25)'); g.addColorStop(0.78, 'rgba(255,255,255,1)'); g.addColorStop(0.86, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const geo = new T3.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
      ering = new T3.Mesh(geo, new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(c), color: 0xffffff, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, fog: false }));
      ering.renderOrder = 1; ering.name = 'idle:eliteRing'; scene.add(ering);
    }
    if (!ering) return;
    ering.visible = !!col; if (!col) return;
    if (ering.userData.col !== col) { ering.userData.col = col; ering.material.color.set(col); }
    const r = Math.max(0.7, monDims().r * 2.2 + 0.35); ering.scale.set(r, 1, r); ering.position.set(mx, 0.014, 0);
    ering.material.opacity = 0.75 + Math.sin(Tm * 2.2) * 0.15;
  }
  // a figure standing built in the scene, by who ('hero' | 'mon' | party id); any: also one not (yet) visible
  function figFor(who, any) {
    const f = who === 'mon' ? mon : who === 'hero' ? hero : party.get(who);
    if (!f || f.dead) return null;
    if (any) return f;
    return f.ready && visibleNow(f) && !f.dying ? f : null;
  }
  function anchorOf(f) {
    const c = camFor(k), p = f.h.object3D.position, x = f.dying && f.corpseX !== undefined ? f.corpseX : p.x;
    const H = f.h.height > 0 ? f.h.height * (f.h.object3D.scale.y || 1) : (f.kind === 'mon' ? monDims().H : 0.86);
    const a = proj(c, x, 0, p.z), b = proj(c, x, H, p.z), size = Math.max(4, a[1] - b[1]);
    const r = f.h.height > 0 ? f.h.radius * (f.h.object3D.scale.x || 1) : (f.kind === 'mon' ? monDims().r : 0.3);
    const hw = Math.max(2, proj(c, x + r, 0, p.z)[0] - a[0]);
    return { x: a[0], y: a[1], size, top: b[1], cx: a[0], cy: a[1] - size * 0.5, hw };
  }
  setShadows();
  return S;
}

window.DCScene3D = { available, create, QUALITY };
})();
