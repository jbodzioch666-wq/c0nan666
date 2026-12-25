/* ==========================================================================
 * DEPTHCRAWL AFK - places3d.js  (3D places that are not fights or trades: the house, the realm's places; THREE and DC3D only)
 * ==========================================================================
 * One classic script, one global: AFKPlaces. A place is shown by scene3d when main.js hands it the context
 * { mode: 'place', id, focus: '<spot>' | null, preview: true } (ui.viewPlace, for as long as the page is open). This file keeps the
 * registry and the manager that builds, feeds, moves and frees the shown place; a place's own file (house3d.js, realm3d.js) only
 * calls AFKPlaces.add.
 *
 *   AFKPlaces.add(id, {
 *     name,                                          'your house' ("Viewing your house")
 *     look: { fog, near, far },                      the air, as a region of scenery3d.js (units past the camera's distance)
 *     light: { hemi: [sky, ground, k], key: [col, k], rim: [col, k], torch: k, sun: k },   as LIGHT in scene3d.js; sun: the shadow light
 *     build: function* (K, P) {},                    the still shell, with scenery3d's kit K (yield after anything costly). K.light, and the
 *                                                    lights of K.prop('brazier') / K.sconce, become P.lamp here; K.seen is always true
 *     stand: { x, z, yaw, y, clip } | null,          where the hero stands (null: the hero is not in this place)
 *     floor: 'wood' | 'stone' | 'dirt' | fn(P),      what his steps sound like
 *     ease: true,                                    the hero stands at ease here: the weapon down by the leg, the shield low (POSE.rest)
 *     home: true,                                    the hero in work clothes, no weapon (else as in a fight)
 *     spots: { <spot>: { cam: { x, y, z, tx, ty, tz }, fit: [w, h], stand } },   the camera's place and what it looks at; fit: that much round
 *                                                    the looked-at point always fits in the part of the banner the cards leave free (the
 *                                                    camera goes nearer or further along its line); stand: the hero's place at this spot
 *     first: '<spot>',                               shown when the focus is null (default: the first spot)
 *     order: ['<spot>', ...],                        spots the arrows on the banner step through (none: no arrows)
 *     label: function (spot, data) {},               the words between the arrows
 *     sync: function (P, data, was) {},              the state (ui.placeData(id): plain JSON) changed; was: the data before, null the first time
 *     update: function (P, dt) {},                   every frame
 *     drift: 0.05 })                                 how far the camera sways (radians)
 *     (a spot may bring narrow: { cam, fit } for a banner less than twice as wide as high, a phone's. hazard: the level steam and sparks run at)
 *
 *   P  (one a showing; all it makes is freed when the place goes)
 *     P.T, P.S, P.D3, P.M (units a metre, 0.4914), P.group, P.t (seconds shown), P.focus (the spot), P.data, P.cam {x, y, z, tx, ty, tz}
 *     P.prop(name, o)         a piece of props3d.js (AFKProps), at once an empty group, filled when the file is there; real metres
 *     P.furn(kind, o)         a DC3D house furnishing            P.piece(kind, o)  a DC3D dungeon furnishing (its flames move)
 *     P.add(obj, o)           anything of your own
 *         o: { x, y, z, rot, scale (a number or [x, y, z]), into (a group; default P.group), cast, seed, glint (comes in with dust and a glint),
 *              prep(obj) (changes to its materials: before its shaders are asked for), contact: [w, d] | true (a soft shadow on the floor under it), shared (its shapes belong to others: not freed), onReady(obj) }
 *     P.take(obj)             out again (freed with the place)
 *     P.lamp(x, y, z, col, k, dist, flicker) -> {on, k, x, y, z}   a light: any number of them; the four nearest the camera's look are lit by the
 *                             scene's own pooled lights (their number never changes), fading over as the camera glides
 *     P.glow(x, y, z, size, col, op, into) / P.flame(x, y, z, size, into) / P.contact(x, z, w, d, k, into)
 *     P.figure({cls, people, gear, work}, {x, z, yaw, y, clip, hz (moved at most so many times a second: bystanders), ease (at ease: arms down)}) -> {f, ready, move(x, z, yaw), play(clip), remove()}   a hero body
 *     P.creature(name | entry, {x, z, yaw, scale, clip, ghost}) -> the same
 *     P.label(text, {x, y, z}, cls) -> {el, set(text), at(x, y, z), remove()}      words over the banner
 *     P.once(key, fn)         fn() the first time only            P.burst(x, y, z, col, n, k)
 *     A place that shows one of several rooms at a time (house3d.js):
 *     P.spot                  the spot really shown while P.focus is only asked for (null: the focus)     P.light, P.aisle   in place of the def's own
 *     P.push                  the camera moved sideways by so much (units)                                P.cut([x, z])      camera and lights at the spot at once, the hero coming in from there
 *     P.snap(fn)              the picture just drawn is laid over the banner, then fn()                   P.fade(k, grow, dir)   how much of it is left (0: gone); it goes from the side dir (1 the right) with a soft edge
 *     P.free(obj, keep)       out and freed now, not with the place (keep: a Set of materials that stay)
 * ========================================================================== */
(function () {
  'use strict';
  var DEFS = {}, UPM = 0.86 / 1.75;

  function add(id, def) {
    DEFS[id] = def; def.id = id;
    // its still shell is a region of scenery3d.js: built a slice a frame, joined by material, its shaders compiled before it is shown
    var SC = window.DCScenery3D;
    if (SC && SC.REGIONS) SC.REGIONS['place:' + id] = { name: def.name, look: def.look, build: function* (K) {
      var P = def.live; K.seen = function () { return true; }; K.clear = function () { return true; };
      if (P) K.light = function (x, y, z, col, k, d, fl) { return P.lamp(x, y, z, col, k, d, fl); };
      yield* def.build(K, P);
    } };
  }

  // env (scene3d.js): { T, D3, scene, SC, BU, body(spec, work, home) -> fig, creature(what, o) -> fig, drop(fig), BODY, project, overlay, ready() }
  function create(env) {
    var T = env.T, D3 = env.D3, S = D3.scenery, scene = env.scene;
    var P = null, def = null, dataStr = '', V = new T.Vector3();
    var pool = env.SC && env.SC.pool || [];
    var cs = null, off = { x: 0.5, y: 0.5 }, hero = { x: 0, z: 0, y: 0, rot: 0, to: null, spot: null, walk: false };

    function glowTex() {
      if (env.glow) return env.glow;
      var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return (env.glow = new T.CanvasTexture(c));
    }
    function shadeMat() {
      if (env.shade) return env.shade;
      var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'), im = x.createImageData(128, 128);
      // (a rounded box's soft foot: dark under it, gone at the edge)
      for (var j = 0; j < 128; j++) for (var i = 0; i < 128; i++) { var u = Math.max(0, Math.abs(i - 63.5) / 63.5 - 0.45) / 0.55, v = Math.max(0, Math.abs(j - 63.5) / 63.5 - 0.45) / 0.55, d = Math.min(1, Math.sqrt(u * u + v * v)); im.data[(j * 128 + i) * 4 + 3] = 255 * Math.pow(1 - d, 1.7); }
      x.putImageData(im, 0, 0);
      return (env.shade = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    }

    function makeP(d) {
      var root = new T.Group(); root.name = 'afkPlace:' + d.id;
      var p = { T: T, S: S, D3: D3, M: UPM, group: root, t: 0, focus: null, data: null, cam: null, def: d, anims: [], lamps: [], n0: 0, spot: null, light: null, aisle: null, push: 0, busy: env.busy, figs: [], labels: [], gone: [], pend: 0, wait: [], show: [], done: {}, onceKeys: {}, dead: false };
      function set(o3, o) {
        o3.position.set(o.x || 0, o.y || 0, o.z || 0); if (o.rot) o3.rotation.y = o.rot;
        if (o.scale != null) { if (Array.isArray(o.scale)) o3.scale.set(o.scale[0], o.scale[1], o.scale[2]); else o3.scale.setScalar(o.scale); }
      }
      function dress(o3, o) {
        o3.traverse(function (m) { if (m.isMesh) { m.castShadow = o.cast !== false && !(m.material && m.material.transparent); m.receiveShadow = true; } });
        if (o.shared) o3.traverse(function (m) { m.userData.afkShared = true; });
      }
      // a piece goes in when its shaders are ready (asked for off the frame, as scenery3d does), its pictures sent to the card before
      function enter(o3, hold, o) {
        dress(o3, o); if (o.prep) o.prep(o3); p.pend++;
        p.wait.push({ o3: o3, hold: hold, o: o, st: 0, t0: performance.now() });
      }
      function holder(o) {
        var h = new T.Group(); set(h, o); (o.into || root).add(h);
        if (o.contact) { var cw = o.contact === true ? null : o.contact; if (cw) { var sh = p.contact(0, 0, cw[0], cw[1], 1, h); sh.position.y = 0.004 / (h.scale.y || 1); } else h.userData.wantContact = true; }
        return h;
      }
      p.add = function (obj, o) { o = o || {}; var h = holder(o); enter(obj, h, o); return h; };
      p.prop = function (name, o) {
        o = o || {}; var h = holder(o); h.name = 'prop:' + name;
        var A = window.AFKProps; if (!A) { if (o.none) o.none(h); return h; }
        p.pend++;
        Promise.resolve(A.load(name)).then(function (m) {
          p.pend--; if (p.dead || h.userData.taken) return;
          if (!m) { if (o.none) o.none(h); return; }
          var w = new T.Group(); w.add(m); w.scale.setScalar(UPM); var o2 = {}; for (var k in o) o2[k] = o[k]; o2.shared = true; enter(w, h, o2);
        }, function () { p.pend--; if (!p.dead && o.none) o.none(h); });
        return h;
      };
      p.furn = function (kind, o) { o = o || {}; var h = holder(o); h.name = 'furn:' + kind; try { var g = S.furn(kind); g.scale.setScalar(0.5); if (o.tint) g.traverse(function (m) { if (m.isMesh && m.material && m.material.color) { m.material = m.material.clone(); m.material.color.multiply(new T.Color(o.tint[0], o.tint[1], o.tint[2])); } }); AFKPost.lights(g); enter(g, h, o); } catch (e) { console.warn('place furn ' + kind + ': ' + (e && e.message)); } return h; };
      p.piece = function (kind, o) {
        o = o || {}; var h = holder(o); h.name = 'piece:' + kind;
        try { var g = AFKPost.lights(S.prop(kind, o.seed || 1, {})), ud = g.userData, ph = (o.seed || 1) * 1.37;
          if (ud.anim) p.anims.push(function (t) { if (h.visible) ud.anim(t, ph); }); if (ud.near) p.anims.push(function (t, dt) { if (h.visible) ud.near(t, ph, 9, dt); });
          enter(g, h, o); } catch (e) { console.warn('place piece ' + kind + ': ' + (e && e.message)); }
        return h;
      };
      p.take = function (h) { if (!h || h.userData.taken) return; h.userData.taken = true; if (h.parent) h.parent.remove(h); p.gone.push(h); };
      p.free = function (h, keep) {
        if (!h || h.userData.taken) return; h.userData.taken = true; if (h.parent) h.parent.remove(h); if (h.userData.afkShared) return;
        var sh = []; h.traverse(function (m) { if (m.userData.afkShared && (!m.parent || !m.parent.userData.afkShared)) sh.push(m); }); sh.forEach(function (m) { if (m.parent) m.parent.remove(m); if (m.userData.free) m.userData.free(); });
        h.traverse(function (m) {
          if (m.isSprite) { m.material.map = null; m.material.dispose(); return; }
          if (!m.geometry) return; m.geometry.dispose(); if (m.isInstancedMesh) m.dispose();
          (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (mt) { if (!mt || mt.userData.keep || keep && keep.has(mt)) return; ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach(function (k) { if (mt[k] && !mt[k].userData.keep) mt[k].dispose(); }); if (mt.isShaderMaterial) for (var u in mt.uniforms) { var tx = mt.uniforms[u].value; if (tx && tx.isTexture && !tx.userData.keep) tx.dispose(); } mt.dispose(); });
        });
      };
      p.cut = function (from) { cs = null; hero.spot = from ? 'door' : null; hero.walk = false; hero.st = null; hero.own = false; if (from) { hero.x = from[0]; hero.z = from[1]; } pool.forEach(function (q) { q.afk = null; q.f = 0; }); p.cutL = true; };
      p.snap = function (fn) { p.after = fn; };
      p.fade = function (k, grow, dir) { if (env.fade) { var s = env.fade.style, e = (1 - k) * 145 - 45, m = dir && k < 1 && k > 0 ? 'linear-gradient(' + (dir > 0 ? 'to left' : 'to right') + ',transparent ' + e.toFixed(1) + '%,#000 ' + (e + 45).toFixed(1) + '%)' : ''; s.maskImage = s.webkitMaskImage = m; s.opacity = 1; s.display = k > 0 ? '' : 'none'; s.transformOrigin = dir > 0 ? '100% 55%' : '0% 55%'; s.transform = grow > 1 ? 'scale(' + grow.toFixed(4) + ')' : ''; } };
      p.lamp = function (x, y, z, col, k, dist, fl) {
        var l = { x: x, y: y, z: z, col: col, k: k, base: k, dist: dist || 3, fl: fl || 0, on: true, ph: p.lamps.length * 1.7, L: { position: new T.Vector3(x, y, z) } };
        p.lamps.push(l); return l;
      };
      p.glow = function (x, y, z, size, col, op, into) {
        var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: col, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: op == null ? 0.6 : op }));
        sp.position.set(x, y, z); sp.scale.setScalar(size); sp.userData.op = sp.material.opacity; (into || root).add(sp); return sp;
      };
      p.flame = function (x, y, z, size, into) {
        var g = S.flame(1), ph = (x * 7.3 + z * 3.1) % 6; g.position.set(x, y, z); (into || root).add(g);
        p.anims.push(function (t) { if (into && !into.visible) return; g.scale.set(size * (0.9 + 0.12 * Math.sin(t * 13 + ph)), size * (0.85 + 0.22 * Math.sin(t * 9.7 + ph * 2) + 0.08 * Math.sin(t * 23 + ph)), size * (0.9 + 0.12 * Math.cos(t * 11 + ph))); g.rotation.y = t * 2; });
        return g;
      };
      p.contact = function (x, z, w, d, k, into) {
        var geo = env.shadeGeo || (env.shadeGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), m = new T.Mesh(geo, shadeMat());
        m.position.set(x, 0.004, z); m.scale.set(w * 1.3, 1, d * 1.3); m.renderOrder = 1; m.userData.afkShared = true; m.receiveShadow = false; (into || root).add(m); return m;
      };
      function handle(f, o) {
        var H = { f: f, get ready() { return f.ready; }, clip: o.clip || 'idle',
          move: function (x, z, yaw) { f.h.object3D.position.set(x, o.y || 0, z); if (yaw != null) f.h.object3D.rotation.y = yaw; },
          play: function (c) { H.clip = c; if (f.ready) f.h.play(c); },
          remove: function () { var i = p.figs.indexOf(H); if (i >= 0) p.figs.splice(i, 1); env.drop(f); } };
        H.hz = o.hz || 0; H.ease = !!o.ease; if (o.ease && f.bodyOpt && f.bodyOpt.set) f.bodyOpt.rest = true; if (o.scale) f.h.object3D.scale.setScalar(o.scale);
        H.move(o.x || 0, o.z || 0, o.yaw || 0); f.h.object3D.visible = false; H.wait = true; p.figs.push(H);
        return H;
      }
      p.figure = function (spec, o) { o = o || {}; var f = env.body(spec, !!spec.work, false); return f ? handle(f, o) : null; };
      p.creature = function (what, o) { o = o || {}; var f = env.creature(what, { ghost: o.ghost, coat: o.coat }); return f ? handle(f, o) : null; };
      p.label = function (text, at, cls) {
        var el = document.createElement('div'); el.className = 'plabel ' + (cls || ''); el.textContent = text; env.overlay.appendChild(el);
        var l = { el: el, w: { x: at.x, y: at.y, z: at.z }, set: function (t) { if (el.textContent !== t) el.textContent = t; }, at: function (x, y, z) { l.w.x = x; l.w.y = y; l.w.z = z; }, remove: function () { el.remove(); var i = p.labels.indexOf(l); if (i >= 0) p.labels.splice(i, 1); } };
        p.labels.push(l); return l;
      };
      // where the hero stands to work a trade at a station (units), turned yaw: {x, z, rot, lift}; the hero's size against a man; what they do now
      p.workAt = function (trade, at, yaw) { return env.workAt ? env.workAt(trade, at, yaw) : null; }; p.heroSize = function () { return env.size ? env.size() : 1; }; p.hero = null;
      // (a big part of the still shell: its shaders asked for now, drawn from the first frames one at a time, the nearest first)
      p.part = function (g, x) { env.compile(g); g.userData.big = true; g.userData.px = x; g.visible = false; p.pend++; p.show.push(g); p.show.sort(function (a, b) { return (b.userData.big ? 1 : 0) - (a.userData.big ? 1 : 0) || Math.abs((a.userData.px || 0) - p.lookX()) - Math.abs((b.userData.px || 0) - p.lookX()); }); return g; };
      p.lookX = function () { var q = d.spots[p.focus]; return q ? q.cam.tx : 0; };
      p.once = function (key, fn) { if (p.onceKeys[key]) return false; p.onceKeys[key] = true; fn(); return true; };
      p.burst = function (x, y, z, col, n, k) { env.BU.burst(x, y, z, col, n, k); };
      return p;
    }

    // what the places draw outside that queue (flames, glows, soft shadows): one of each kept here, its shaders asked for while the shell is being
    // built, so the first frame that shows a place does not link them. (kept: a program goes with its last material)
    var primed = null;
    function prime(R, cam) {
      primed = new T.Group(); primed.add(S.flame(1), new T.Sprite(new T.SpriteMaterial({ map: glowTex(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })), new T.Mesh(new T.PlaneGeometry(1, 1), shadeMat().clone()));
      try { R.compile(primed, cam, scene); } catch (e) { /* when they are drawn */ }
    }
    // the queue of pieces: shaders asked for, then waited on, then pictures sent, one picture a frame; whatever is ready goes in
    function pump(R, cam) {
      var t0 = performance.now();
      for (var i = 0; i < P.wait.length && performance.now() - t0 < 5; i++) {
        var w = P.wait[i];
        if (w.hold.userData.taken) { P.wait.splice(i--, 1); P.pend--; continue; }
        if (w.st === 0) {
          // (a mesh at a time, and only a material not asked for yet: new programs for no more than a few ms a frame)
          if (!w.list) { w.list = []; w.mats = []; w.o3.traverse(function (m) { if (m.material) w.list.push(m); }); }
          var asked = false;
          while (w.list.length && (!asked || performance.now() - t0 < 2.5)) { var me = w.list.shift(); (Array.isArray(me.material) ? me.material : [me.material]).forEach(function (mt) { var k = mt.uuid + (me.isSkinnedMesh ? 's' : ''); if (P.done[k]) { w.mats.push(mt); return; } P.done[k] = true; asked = true; try { R.compile(me, cam, scene); w.mats.push(mt); } catch (e) { /* when it is drawn */ } }); }
          if (w.list.length) break;
          if (asked) { w.st = 0.5; if (performance.now() - t0 > 2.5) break; i--; continue; }
          w.st = 0.5;
        }
        if (w.st === 0.5) {
          w.tex = []; w.o3.traverse(function (m) { if (!m.material) return; (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (mt) { ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach(function (k) { if (mt[k] && w.tex.indexOf(mt[k]) < 0) w.tex.push(mt[k]); }); }); });
          w.st = 1; continue;
        }
        var ok = env.linked(w.mats);
        if (!ok && performance.now() - w.t0 < 5000) continue;
        if (!env.send(w.tex)) continue;
        w.hold.add(w.o3); P.wait.splice(i--, 1); if (w.o.glint) P.pend--; else { w.o3.visible = false; P.show.push(w.o3); }
        if (w.hold.userData.wantContact) { var bb = new T.Box3().setFromObject(w.o3); w.hold.worldToLocal(bb.min); w.hold.worldToLocal(bb.max); P.contact((bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2, Math.abs(bb.max.x - bb.min.x), Math.abs(bb.max.z - bb.min.z), 1, w.hold); }
        if (w.o.glint) glint(w.hold);
        if (w.o.onReady) w.o.onReady(w.o3);
      }
    }
    // a new piece: dust off the floor round it, a warm glint over it, and it settles into place
    function glint(h) {
      var bb = new T.Box3().setFromObject(h); if (bb.isEmpty()) return;
      var c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3()), t0 = P.t, y0 = h.position.y, p0 = P;
      // (puffs of dust along its foot, a few motes of light rising off it)
      for (var i = 0; i < 6; i++) (function (i) {
        var m = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xb09a78, transparent: true, depthWrite: false, opacity: 0 })), x = c.x + ((i + 0.5) / 6 - 0.5) * (s.x + 0.1), v = (i / 5 - 0.5) * 0.25; P.group.add(m);
        p0.anims.push(function () { var u = (p0.t - t0 - i * 0.03) / 1.1; if (u < 0 || u > 1.2) return; u = Math.min(1, u); m.position.set(x + v * u, bb.min.y + 0.03 + 0.1 * u, bb.max.z + 0.03); m.scale.setScalar(0.12 + 0.3 * Math.sqrt(u)); m.material.opacity = 0.42 * Math.min(1, u * 8) * (1 - u); m.visible = u < 1; });
        var g = P.glow(x, c.y, bb.max.z + 0.05, 0.03 + (i % 3) * 0.012, 0xffd890, 0);
        p0.anims.push(function () { var u = (p0.t - t0 - i * 0.05) / 1.3; if (u < 0 || u > 1.2) return; u = Math.min(1, u); g.position.set(x + 0.04 * Math.sin(u * 5 + i), bb.min.y + s.y * (0.2 + (i * 0.37 % 0.6)) + 0.22 * u, bb.max.z + 0.05); g.material.opacity = Math.sin(u * Math.PI); g.visible = u < 1; });
      })(i);
      var sp = P.glow(c.x, c.y, bb.max.z + 0.06, Math.max(s.x, s.y) * 2.1, 0xffc878, 0), p = P, gk = 0.75 / Math.max(1, Math.sqrt(P.wait.length + (P.glints = (P.glints || 0) + 1)) * 0.6);
      p.anims.push(function () { var u = (p.t - t0) / 1.5; if (u > 1.1) return; u = Math.min(1, u); h.position.y = y0 + 0.07 * Math.pow(1 - Math.min(1, u * 2.4), 2); sp.material.opacity = gk * Math.sin(Math.min(1, u * 1.15) * Math.PI) * (1 - u); if (u >= 1 && sp.visible) { sp.visible = false; p.glints--; } });
    }

    function show(id) {
      if (P && P.def.id === id) return; hide();
      def = DEFS[id]; if (!def) return;
      P = def.live = makeP(def); P.group.visible = false; scene.add(P.group); dataStr = ''; cs = null; hero.spot = null; hero.to = null;
    }
    function hide() {
      if (!P) return;
      var p = P; P = null; def.live = null; def = null; p.dead = true; p.fade(0);
      p.figs.slice().forEach(function (H) { env.drop(H.f); }); p.labels.slice().forEach(function (l) { l.el.remove(); });
      pool.forEach(function (q) { q.L.intensity = 0; q.afk = null; });
      // (shapes that belong to others - a prop's shared mesh, the soft shadow - are taken out before the rest is freed)
      var all = [p.group].concat(p.gone); p.wait.forEach(function (w) { all.push(w.o3); });
      all.forEach(function (g) {
        var sh = []; g.traverse(function (m) { if (m.userData.afkShared && (!m.parent || !m.parent.userData.afkShared)) sh.push(m); }); sh.forEach(function (m) { if (m.parent) m.parent.remove(m); if (m.userData.free) m.userData.free(); });
        if (g.userData.afkShared) return;
        g.traverse(function (m) { if (m.isSprite && m.material) { m.material.dispose(); m.material.map = null; } });
        try { S.release(g); } catch (e) { console.warn('place: release ' + (e && e.message || e)); }
      });
      if (p.group.parent) p.group.parent.remove(p.group);
    }
    function spotOf() { return def && (def.spots[P.spot || P.focus] || def.spots[def.first] || def.spots[Object.keys(def.spots)[0]]); }
    function focus(f) { if (P) P.focus = f && def.spots[f] ? f : def.first || Object.keys(def.spots)[0]; }
    function sync(data) {
      if (!P || !data) return; var s = JSON.stringify(data); if (s === dataStr) return;
      var was = P.data; dataStr = s; P.data = JSON.parse(s);
      try { if (def.sync) def.sync(P, P.data, was); } catch (e) { console.warn('place ' + def.id + ' sync: ' + (e && e.stack || e)); }
    }

    // ---- the lights: the pooled ones go to the lamps nearest what the camera looks at
    function lamps(dt) {
      if (!pool.length) return;
      var on = P.lamps.filter(function (l) { return l.on && l.k > 0; });
      on.forEach(function (l) { l.s = Math.hypot(l.x - cs.tx, (l.z - cs.tz) * 0.5) / Math.sqrt(0.3 + l.k) - (pool.some(function (q) { return q.afk === l; }) ? 0.12 : 0); });
      on.sort(function (a, b) { return a.s - b.s; }); var top = on.slice(0, pool.length);
      pool.forEach(function (q) {
        q.f = P.cutL ? 1 : q.f || 0; if (P.cutL) q.afk = top[pool.indexOf(q)] || null;
        if (q.afk && top.indexOf(q.afk) >= 0) { q.f = Math.min(1, q.f + dt / 0.3); }
        else { q.f = Math.max(0, q.f - dt / 0.2); if (q.f <= 0) { q.afk = null; for (var i = 0; i < top.length; i++) if (!pool.some(function (r) { return r.afk === top[i]; })) { q.afk = top[i]; break; } } }
        var l = q.afk; if (!l) { q.L.intensity = 0; return; }
        q.L.position.set(l.x, l.y, l.z); q.L.color.setHex(l.col); q.L.distance = l.dist; q.L.decay = 1.6;
        var t = P.t, fk = 1 + l.fl * (0.55 * Math.sin(t * 11 + l.ph) + 0.3 * Math.sin(t * 17.3 + l.ph * 2) + 0.15 * Math.sin(t * 29 + l.ph));
        q.L.intensity = l.k * q.f * fk;
      });
      P.cutL = false;
    }

    // ---- the camera: along the spot's own line, as far off as what must be seen (fit) needs in the part of the banner that is free
    function camera(dt, cam, w, h, fov, free) {
      var sp = spotOf(); if (sp.narrow && w < h * 2) sp = sp.narrow; var c = sp.cam, tan = Math.tan(fov * Math.PI / 360), D = Math.hypot(c.x - c.tx, c.y - c.ty, c.z - c.tz) || 1, k = 1;
      var fw = Math.max(0.2, free.x1 - free.x0), fh = Math.max(0.2, free.y1 - free.y0);
      if (sp.fit) k = Math.max(sp.fit[0] / (2 * tan * (w / h) * fw), sp.fit[1] / (2 * tan * fh)) / D;
      var want = { x: c.tx + (c.x - c.tx) * k, y: c.ty + (c.y - c.ty) * k, z: c.tz + (c.z - c.tz) * k, tx: c.tx, ty: c.ty, tz: c.tz }, ox = (free.x0 + free.x1) / 2, oy = (free.y0 + free.y1) / 2;
      if (!cs) { cs = want; off.x = ox; off.y = oy; }
      var far = Math.hypot(want.tx - cs.tx, want.tz - cs.tz), a = 1 - Math.exp(-dt * (far > 3 ? 2.4 : 3.2));
      P.near = Math.abs(want.tx - cs.tx) < 0.3; for (var q in want) cs[q] += (want[q] - cs[q]) * a;
      off.x += (ox - off.x) * a; off.y += (oy - off.y) * a;
      var dr = def.drift == null ? 0.05 : def.drift, yaw = dr * Math.sin(P.t * 0.13), dx = cs.x - cs.tx, dz = cs.z - cs.tz, br = 1 + 0.01 * Math.sin(P.t * 0.23);
      cam.fov = fov; cam.position.set(cs.tx + P.push + (dx * Math.cos(yaw) + dz * Math.sin(yaw)) * br, cs.y, cs.tz + (dz * Math.cos(yaw) - dx * Math.sin(yaw)) * br); cam.lookAt(cs.tx + P.push, cs.ty, cs.tz);
      cam.setViewOffset(w, h, (0.5 - off.x) * w, (0.5 - off.y) * h, w, h); cam.updateMatrixWorld(true);
      P.cam = cs;
      return { cx: cs.tx, cz: cs.tz, ly: cs.ty, D: cam.position.distanceTo(V.set(cs.tx, cs.ty, cs.tz)), yaw: 0 };
    }

    // ---- the hero: at the spot's own place, else the place's; walking there when it is near, from just outside the view when it is far
    // (o: { fig: the hero's figure, cls, flat: nothing to stand on just now } - with them, and the clip of walk3d.js there, he walks by footprints; without, the old way:
    // the points in straight lines, the legs by scene3d's homePose)
    function heroStep(dt, o) {
      var sp = spotOf(), st = sp.stand !== undefined ? sp.stand : def.stand; if (!st) return null;
      var key = st.x + ',' + st.z, WA = env.walk, high = (st.y || 0) + (o && o.flat ? 0 : st.lift || 0), own = !!(WA && o && o.fig && window.AFKWalk.ready() && WA.kitOf(o.fig)), front = st.front ? st.front : st.seat ? 0.2 * Math.max(0.62, env.size ? env.size() : 1) + (st.foot > 0.01 ? 0.1 : 0.03) : 0;
      if (!o && hero.spot !== null && P.hero && P.hero.own) return P.hero;   // (only asked where he is)
      if (own && !hero.own && !hero.walk && hero.spot === key && (!hero.path || hero.arrive > 0.35)) { hero.own = true; WA.put(st.x, st.z, st.yaw || 0, high, front); }
      if (hero.own && WA) { if (o) WA.step(dt); hero.x = WA.x; hero.z = WA.z; hero.rot = WA.yaw; hero.walk = WA.state === 'go' || WA.state === 'out'; if (!own && o) { hero.own = false; WA.put(hero.x, hero.z, hero.rot); if (hero.walk) hero.spot = null; } }
      if (hero.spot === null || !P.group.visible) { hero.x = st.x; hero.z = st.z; hero.rot = st.yaw || 0; hero.spot = key; hero.st = st; hero.walk = false; hero.path = null; hero.own = own; hero.box = high; if (WA) WA.put(st.x, st.z, st.yaw || 0, high, front); }
      else if (hero.spot !== key) {
        // (out the way they came in - a stand's `via`, points from the aisle to it - along the aisle, and in to the new place; the way from far off
        // starts just out of view)
        var dx0 = st.x - hero.x, lim = dx0 > 0 ? 1.95 : 1.7, ai = P.aisle != null ? P.aisle : def.aisle, far = Math.abs(dx0) > lim, pts = [], old = hero.st || st, inn = st.via || [], door = hero.spot === 'door';
        if (own && hero.own && !far && !door) { var fr0 = WA.from(); hero.x = fr0.x; hero.z = fr0.z; }
        if (far) { hero.x = st.x - Math.sign(dx0) * lim; hero.z = ai != null ? ai : st.z; } else if (!hero.walk) (old.via || []).slice().reverse().forEach(function (q) { pts.push(q); });
        if (ai != null) { var fr = pts.length ? pts[pts.length - 1] : [hero.x, hero.z], to = inn.length ? inn[0] : [st.x, st.z]; if (Math.abs(to[0] - fr[0]) > 0.3 || inn.length) { pts.push([fr[0] + Math.sign(to[0] - fr[0]) * Math.min(Math.abs(to[0] - fr[0]), Math.abs(ai - fr[1])) * 0.6, ai]); pts.push([to[0], ai]); } }
        inn.forEach(function (q) { pts.push(q); }); pts.push([st.x, st.z]);
        hero.spot = key; hero.st = st; hero.path = pts; hero.walk = true; hero.arrive = 0;
        if (own) {
          var ln = 0, pw = [[hero.x, hero.z]].concat(pts); for (var i = 1; i < pw.length; i++) ln += Math.hypot(pw[i][0] - pw[i - 1][0], pw[i][1] - pw[i - 1][1]);
          if (!hero.own) WA.put(hero.x, hero.z, hero.rot, 0);
          if (!hero.own || far || door) hero.box0 = null; else if (old !== st && WA.y > 0.01) hero.box0 = { x: old.x, z: old.z, rot: old.yaw || 0, y: WA.y };
          hero.own = WA.go(o.fig, pw, { x: st.x, z: st.z, yaw: st.yaw || 0, y: high, sitZ: front, seat: st.seat, slow: !!st.trade }, { m: st.brisk ? 1.2 : Math.max(0.45, Math.min(1.05, 0.42 + 0.28 * ln)), roll: far || door, cls: o.cls });
          if (hero.own) { hero.x = WA.x; hero.z = WA.z; hero.rot = WA.yaw; }
        } else hero.own = false;
      }
      var k = env.size ? env.size() : 1, step = 0.27 * (0.35 + 0.65 * k);
      if (hero.own) {
        var up = !hero.walk, B0 = hero.box0; if (B0 && (Math.hypot(WA.x - B0.x, WA.z - B0.z) > 0.3 && WA.y < 0.002)) B0 = hero.box0 = null;
        // (standing, and the stand itself has changed under him)
        if (WA.state === null && (Math.abs(WA.y - high) > 1e-4 || Math.abs(Math.sin((WA.yaw - (st.yaw || 0)) / 2)) > 1e-4)) WA.put(st.x, st.z, st.yaw || 0, high, front);
        var bx = B0 ? { x: B0.x, z: B0.z, rot: B0.rot, lift: B0.y } : high > 0 ? { x: st.x, z: st.z, rot: st.yaw || 0, lift: high } : { lift: 0 };
        return P.hero = { x: WA.x, z: WA.z, y: WA.y, lift: 0, rot: WA.yaw, floor: typeof def.floor === 'function' ? def.floor(P) : def.floor || 'wood', clip: up ? st.clip || (def.home ? 'ease' : 'idle') : 'walk', seat: st.seat, desk: up && st.desk, pad: st.pad, sx: st.x, sz: st.z, syaw: st.yaw || 0, foot: st.foot, book: up && st.book, ph: 0, step: step, trade: up ? st.trade || null : null, tier: st.tier, place: true, own: true, box: bx };
      }
      if (hero.walk && dt > 0) {
        var v = 0.66 * (0.45 + 0.55 * k) * (st.brisk || 1) * dt, q = hero.path[0], ex = q[0] - hero.x, ez = q[1] - hero.z, d = Math.hypot(ex, ez);
        while (d <= v + 0.01 && hero.path.length > 1) { hero.path.shift(); q = hero.path[0]; ex = q[0] - hero.x; ez = q[1] - hero.z; d = Math.hypot(ex, ez); }
        if (d <= v + 0.005) { hero.x = st.x; hero.z = st.z; hero.walk = false; }
        else { hero.x += ex / d * v; hero.z += ez / d * v; hero.rot = Math.atan2(ex, ez); hero.ph = ((hero.ph || 0) + v / (2 * step)) % 1; }
      }
      if (!hero.walk) hero.arrive = (hero.arrive || 0) + dt;
      // (arrived: turned to the work first, then at it)
      var at = !hero.walk && (hero.arrive > 0.35 || !hero.path);
      return P.hero = { x: hero.x, z: hero.z, y: (hero.walk ? 0 : st.y || 0), lift: at ? st.lift || 0 : 0, rot: hero.walk ? hero.rot : st.yaw || 0, clip: hero.walk ? 'walk' : at ? st.clip || (def.home ? 'ease' : 'idle') : 'ease', seat: st.seat, desk: at && st.desk, pad: st.pad, sx: st.x, sz: st.z, syaw: st.yaw || 0, foot: st.foot, book: at && st.book, ph: hero.ph || 0, step: step, trade: at ? st.trade || null : null, tier: st.tier, place: true };
    }

    // a figure is shown once its body is on and its shaders are linked (asked for while it is still out of sight): no stall in the frame it comes
    function dressed(H, R, cam) {
      var now = performance.now(); H.t0 = H.t0 || now; if (now - H.t0 > 6000) return true;
      if (H.f.bodyKey && !(env.BODY ? env.BODY.whole(H.f) : H.f.afkBody)) return now - H.t0 > 4000;
      if (!H.mats) { try { H.mats = Array.from(R.compile(H.f.h.object3D, cam, scene)); } catch (e) { H.mats = []; } return false; }
      if (!env.linked(H.mats)) return false;
      // (then its pictures go to the card, a few ms of them a frame over everything waiting)
      if (!H.tex) { H.tex = env.BODY ? env.BODY.pictures(H.f) : []; H.f.h.object3D.traverse(function (m) { if (!m.material || m.layers.mask !== 1) return; (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (mt) { ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach(function (k) { if (mt[k] && mt[k].image && H.tex.indexOf(mt[k]) < 0) H.tex.push(mt[k]); }); }); }); }
      return env.send(H.tex);
    }
    function frame(dt, R, cam) {
      if (!P) return; P.t += dt; if (!primed) { if (++P.n0 > 2 && !env.busy()) prime(R, cam); }
      P.group.visible = env.SC ? env.SC.ready : true;
      // (a few pieces a frame are drawn for the first time, not a whole house in one)
      // (into a group that is not seen as many as there are: they cost nothing yet; small ones a dozen, as long as they are few points)
      for (var s = 0, np = 0; P.group.visible && P.show.length && s < 14 && np < 26000; s++) { var o3 = P.show.shift(), seen = true, q0; for (q0 = o3.parent; q0; q0 = q0.parent) if (!q0.visible) seen = false; o3.visible = true; P.pend--; if (o3.userData.big) break; if (seen) o3.traverse(function (m) { if (m.geometry && m.geometry.attributes.position) np += m.geometry.attributes.position.count; }); else s--; }
      for (var i = 0; i < P.anims.length; i++) P.anims[i](P.t, dt);
      P.figs.forEach(function (H) {
        if (H.show === false && !H.wait) { H.f.h.object3D.visible = false; H.acc = 0; return; }   // (out of sight: at rest)
        if (H.wait && H.f.ready && dressed(H, R, cam)) { H.wait = false; H.f.h.object3D.visible = true; H.f.h.play(H.clip); }
        var fd = dt; if (H.hz) { H.acc = (H.acc || 0) + dt; if (!H.wait && H.acc < 1 / H.hz - 0.001) fd = 0; else { fd = Math.min(0.1, H.acc); H.acc = 0; } }   // (hz: moved at most so often)
        if (fd) { if (!H.f.making) H.f.h.update(fd); if (H.ease && !(H.f.bodyOpt && H.f.bodyOpt.set) && env.ease) env.ease(H.f); if (H.f.bodyKey && env.BODY) env.BODY.update(H.f, fd); }
        if (!P.group.visible) H.f.h.object3D.visible = false; else if (!H.wait) H.f.h.object3D.visible = H.show !== false;
      });
      if (cs) lamps(dt);
      if (P.wait.length && !env.busy()) pump(R, cam);   // (after the figures: a frame that read a hand has no pictures sent in it)
      try { if (def.update) def.update(P, dt); } catch (e) { P.once('updErr', function () { console.warn('place ' + def.id + ' update: ' + (e && e.stack || e)); }); }
    }
    // the picture just drawn laid over the banner (P.snap): what is changed under it is not seen changing
    function after(R) {
      if (!P || !P.after) return; var fn = P.after, c = env.fade, g = R.domElement; P.after = null;
      if (!c) { c = env.fade = document.createElement('canvas'); c.className = 'placefade'; c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none'; }
      if (c.parentNode !== env.overlay) env.overlay.insertBefore(c, env.overlay.firstChild);
      if (c.width !== g.width || c.height !== g.height) { c.width = g.width; c.height = g.height; }
      try { c.getContext('2d').drawImage(g, 0, 0); P.fade(1); } catch (e) { P.fade(0); }
      fn();
    }
    // the words over the place: whole inside the banner, clear of the cards and boxes on it and of one another
    var boxes = [], boxAt = 0;
    function labels(w, h) {
      if (!P) return;
      var now = performance.now(), set = [], st = env.overlay.parentNode;
      if (now - boxAt > 400) { boxAt = now; boxes = []; var sr = st.getBoundingClientRect(); document.querySelectorAll('.placenav, .viewnote, #taskCard, #qTrack').forEach(function (n) { var q = n.getBoundingClientRect(); if (q.width && q.height) boxes.push([q.left - sr.left - 4, q.top - sr.top - 3, q.right - sr.left + 4, q.bottom - sr.top + 3]); }); }
      P.labels.forEach(function (l) {
        var q = env.project(l.w.x, l.w.y, l.w.z), t = l.el.textContent; if (l.mt !== t) { l.mt = t; l.el.style.display = ''; l.lw = l.el.offsetWidth; l.lh = l.el.offsetHeight; }
        var on = P.group.visible && t && q[2] < 1 && q[0] > 8 && q[0] < w - 8 && l.el.style.opacity !== '0', hw = l.lw / 2 + 4, x = Math.max(hw, Math.min(w - hw, q[0])), y = Math.max(l.lh + 3, Math.min(h - 3, q[1]));
        if (on) for (var k = 0; k < 3; k++) boxes.concat(set).forEach(function (b, i) {
          if (!on || x + hw <= b[0] || x - hw >= b[2] || y <= b[1] || y - l.lh >= b[3]) return;
          // (whose own point lies behind a box is not named; else it moves aside: under a box at the top, over one at the foot, up from another name)
          if (i < boxes.length && q[0] > b[0] && q[0] < b[2] && b[3] - b[1] > 60) { on = false; return; }
          if (i < boxes.length && b[3] - b[1] > 60) x = b[2] + hw; else if (i >= boxes.length) { if (b[1] - l.lh > 3 && !boxes.some(function (c) { return x + hw > c[0] && x - hw < c[2] && b[1] - 1 > c[1] && b[1] - 1 - l.lh < c[3]; })) y = b[1] - 1; else y = b[3] + l.lh + 1; } else y = b[1] < h / 2 ? b[3] + l.lh : b[1] - 1;
        });
        l.el.style.display = on ? '' : 'none'; if (!on) return; set.push([x - hw + 3, y - l.lh, x + hw - 3, y]);
        l.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%)';
      });
    }
    function info() {
      if (!P) return null;
      var n = 0; P.group.traverse(function (m) { if (m.isMesh) n++; });
      return { id: def.id, focus: P.focus, ready: !!(P.group.visible && P.data && !P.pend), pending: P.pend, meshes: n, lamps: P.lamps.filter(function (l) { return l.on; }).length, lit: pool.filter(function (q) { return q.afk; }).length, figures: P.figs.length,
        cam: cs ? { tx: +cs.tx.toFixed(2), z: +cs.z.toFixed(2) } : null, hero: { x: +hero.x.toFixed(2), z: +hero.z.toFixed(2), walk: hero.walk, own: !!hero.own }, extra: def.info ? def.info(P) : null };
    }
    return { show: show, hide: hide, focus: focus, sync: sync, frame: frame, after: after, light: function () { return P && P.light || def && def.light || null; }, camera: camera, labels: labels, heroStep: heroStep, info: info, get P() { return P; }, get def() { return def; } };
  }

  window.AFKPlaces = { add: add, get: function (id) { return DEFS[id] || null; }, ids: function () { return Object.keys(DEFS); }, create: create, UPM: UPM };
})();
