/* ==========================================================================
 * DEPTHCRAWL AFK - scene3d.js  (the 3D fight view; THREE and DC3D only, no game rules)
 * ==========================================================================
 * One classic script, one global: AFKScene. It owns a WebGL canvas inside a container and draws the hero and the foe
 * (DC3D figures from m3d.js) in the zone's place (DCScenery3D, scenery3d.js), with the skill effects of fx3d.js
 * (DCFx3D), the particle bursts of DC3D.bursts and DOM text over the canvas (damage numbers, callouts, banners).
 * main.js hands it the rules' events and a little of view(); it never reads the rules itself.
 *
 *   AFKScene.available()               -> true when THREE, DC3D and WebGL are there
 *   AFKScene.create({container, text}) -> scene | null
 *       text(e) -> string | null       labels for gather / craft / loot events (main.js names them from AFK_DATA)
 *   scene
 *     .setHero({cls, people, gear})    the hero's look: class, people, worn items ({slot: {tier, rar}}); rebuilt when it changes
 *     .setContext(ctx)                 {mode:'fight', zone} | {mode:'work', trade, tier}: the place, its light, the station
 *     .sync(v)                         every frame: {phase, foe} from view(): spawns or drops the foe figure to match
 *     .events(list)                    the rules' events of this frame, in order
 *     .frame(dt)                       advance (game seconds: main scales dt by its time scale) and draw
 *     .info()                          figures, region, counts of events handled, renderer numbers, fps of the last second
 *     .dispose()
 *
 * The stage (world units = Depthcrawl tiles): the hero's feet at (0, 0, 0.25) facing +x (turned FACE toward the camera, a
 * three-quarter view), the foe at (foeX, 0, 0) facing -x, foeX from its size (1.15 - 2.8). The camera looks from +z, 11 degrees
 * down, drifting slowly side to side, at the distance that keeps both figures inside the view's safe area (clear of the bars).
 * ========================================================================== */
(function () {
  'use strict';

  var ZONE_REGION = { bramblewood: 'beast', delvings: 'dungeon', fen: 'swamp', barrows: 'undead' };
  var ZONE_HAZARD = { bramblewood: 0.7, delvings: 0, fen: 0.75, barrows: 0.9 };
  var WORK_REGION = { mining: 'construct', smithing: 'afkSmithy', fishing: 'swamp', cooking: 'afkCamp' };
  var WORK_HAZARD = { mining: 0.6, smithing: 0.6, fishing: 0.5, cooking: 0.4 };
  // each place's light: hemi [sky, ground, intensity], key [colour, intensity], rim [colour, intensity], torch intensity
  var LIGHT = {
    beast:     { hemi: [0xd6ead0, 0x1e2a16, 0.72], key: [0xfff0c8, 1.3],  rim: [0xa8d8a0, 0.85], torch: 0.25 },
    dungeon:   { hemi: [0xd8dcea, 0x2a2018, 0.58], key: [0xffd6a0, 1.25], rim: [0x9fb4ff, 0.9],  torch: 1.4 },
    swamp:     { hemi: [0xcadcb8, 0x1a2214, 0.66], key: [0xeef2c0, 1.15], rim: [0x88c8a0, 0.95], torch: 0.2 },
    undead:    { hemi: [0xccccE4, 0x181020, 0.58], key: [0xccd4ff, 1.1],  rim: [0xb48cff, 1.1],  torch: 0.45 },
    construct: { hemi: [0xe4d6c6, 0x302010, 0.66], key: [0xffcc98, 1.3],  rim: [0xffa060, 0.85], torch: 1.1 }
  };
  LIGHT.afkSmithy = LIGHT.construct; LIGHT.afkCamp = LIGHT.beast;
  var CLASS_LOOK = { warden: 'Fighter', purse: 'Rogue', pyro: 'Wizard', stalker: 'Ranger' };
  var RACE = { human: 'Human', dwarf: 'Dwarf', orc: 'Half-Orc' };
  var GEAR_KEY = { weapon: 'weapon', offhand: 'offhand', head: 'head', chest: 'chest', legs: 'legs', hands: 'arms', feet: 'feet' };
  // ore crystals of each tier (copper, iron, blacksteel, moonsilver, dragonglass)
  var ORE = [
    { col: 0xa0522d, emi: 0x1a0800, rock: '#8a7a6a', metal: 0.85, rough: 0.4 }, { col: 0x6f7378, emi: 0x000000, rock: '#7c7a74', metal: 0.9, rough: 0.45 },
    { col: 0x22262e, emi: 0x060a14, rock: '#5a5a5e', metal: 0.9, rough: 0.3 }, { col: 0xcfd8ec, emi: 0x202838, rock: '#8a8c92', metal: 0.9, rough: 0.2 },
    { col: 0x0e2a1c, emi: 0x0a4a2a, rock: '#4a4e4a', metal: 0.1, rough: 0.06 }
  ];
  var FISH = { x: 1.5, z: -3.6 };   // where the harpoon goes in (the Mire's water, past the reeds of its edge)
  var FACE = 0.42, HERO_Z = 0.25, FOV = 30, PITCH = 11 * Math.PI / 180;
  var SAFE = { x0: 0.06, x1: 0.94, y0: 0.2, y1: 0.9 };

  function available() {
    try { return !!(window.THREE && window.DC3D && window.DC3D.supported()); } catch (e) { return false; }
  }

  // the game's look tier (0..6, a colour of metal, leather or cloth) for an item of tier 1..5 (copper, iron, blacksteel,
  // moonsilver, dragonglass): metal bronze .. green, leather browns then black then green, cloth tan, blue, purple ...
  var TIER_LOOK = { metal: [0, 1, 2, 3, 4], hide: [0, 1, 6, 2, 3], cloth: [1, 0, 2, 3, 4] };
  function tierLook(fam, t) { var a = TIER_LOOK[fam] || TIER_LOOK.metal; return a[Math.max(1, Math.min(5, t)) - 1]; }

  // the hero's look: the class's Depthcrawl look in the people's race, its pieces at the tier of what is worn
  function heroLook(o) {
    var base = window.DC3D.CLASSES[CLASS_LOOK[o.cls] || 'Fighter'];
    var look = JSON.parse(JSON.stringify(base));
    look.race = RACE[o.people] || 'Human';
    var g = o.gear || {};
    for (var s in GEAR_KEY) {
      var k = GEAR_KEY[s], piece = look.gear[k], it = g[s];
      if (!piece) continue;
      if (!it) {
        // nothing worn there: no helm, no off-hand; the rest stays as plain gear of the lowest tier
        // (a plain tunic and trousers for the unarmoured: cloth of the lowest tier, no gauntlets)
        if (s === 'head' || s === 'offhand' || s === 'hands') { delete look.gear[k]; continue; }
        if (!piece.staff) look.gear[k] = o.cls === 'pyro' ? { fam: 'cloth', tier: 1 } : { fam: 'hide', tier: 1 };
        continue;
      }
      if (!piece.staff) piece.tier = tierLook(piece.fam || 'metal', it.tier);
    }
    if (g.head && !look.gear.head) { var fam = o.cls === 'pyro' ? 'cloth' : o.cls === 'warden' ? 'metal' : 'hide'; look.gear.head = { fam: fam, tier: tierLook(fam, g.head.tier) }; }
    return look;
  }

  function create(o) {
    if (!available()) return null;
    o = o || {};
    var T = window.THREE, D3 = window.DC3D;
    var box = o.container;
    var canvas = document.createElement('canvas'); canvas.className = 'scene3d';
    box.appendChild(canvas);
    var overlay = document.createElement('div'); overlay.className = 'scene-fx';
    box.appendChild(overlay);
    var R;
    try { R = D3.renderer({ canvas: canvas, antialias: true, shadows: true, pixelRatio: Math.min(2, window.devicePixelRatio || 1) }); } catch (e) { R = null; }
    if (!R) { canvas.remove(); overlay.remove(); return null; }
    R.shadowMap.type = T.PCFSoftShadowMap;

    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(FOV, 1, 0.1, 140);
    var L = D3.lights(scene, 'dungeon');
    var target = new T.Object3D(); scene.add(target); L.key.target = target;
    var keyDir = new T.Vector3(0.35, 1.0, 0.85).normalize();
    // the shadows come from a light of their own nearly overhead (the key is on the camera's side and would hide them)
    var sun = new T.DirectionalLight(0xffffff, 0.6); sun.target = target; sun.castShadow = true; scene.add(sun);
    var sunDir = new T.Vector3(0.28, 1.0, 0.32).normalize();
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    var SC = window.DCScenery3D ? window.DCScenery3D.create({ scene: scene, quality: 'high' }) : null;
    var FX = null;
    try { if (window.DCFx3D) FX = window.DCFx3D.create({ scene: scene, camera: cam, renderer: R, quality: 'high' }); } catch (e) { FX = null; }
    var BU = D3.bursts(scene);
    // a plain floor under everything until the place is built (and where it has none)
    var floor = D3.ground({ radius: 30, color: '#26231f' }); floor.position.y = -0.002; scene.add(floor);

    var Tm = 0, disposed = false, region = null, ctx = { mode: 'fight', zone: 'bramblewood' }, ctxKey = '';
    var hero = null, heroKey = '', heroNext = null, foe = null, corpses = [], heroDown = false, riseAt = 0;
    var sched = [], last = { hero: null, foe: null }, counts = {}, deadKey = null;
    var station = null, workT = 0, workPeriod = 2, phase = 'idle';
    var camS = null, shake = 0, ering = null;
    var fps = { n: 0, t: 0, v: 0 };
    var arrows = [];
    var tmpV = new T.Vector3();

    // ------------------------------------------------------------- figures
    function mkFig(kind, what, opts) {
      var h = kind === 'hero' ? D3.hero(what, opts || {}) : D3.creature(what, opts || {});
      if (!h) return null;
      var f = { kind: kind, h: h, ready: false, busyTo: 0, flashAt: -9, dead: false, x: 0, z: 0, rot: 0 };
      scene.add(h.object3D);
      h.object3D.traverse(function (m) { if (m.isMesh) { m.castShadow = true; } });
      h.ready.then(function () {
        if (f.dead) return;
        f.ready = !h.failed && h.height > 0;
        h.object3D.traverse(function (m) { if (m.isMesh) m.castShadow = true; });
        if (f.onReady) { var fn = f.onReady; f.onReady = null; fn(); }
      });
      return f;
    }
    function dropFig(f) { if (!f || f.dead) return; f.dead = true; try { f.h.dispose(); } catch (e) { /* ignore */ } }
    function alive(f) { if (!f || f.dead) return false; var s = f.h.state; return s !== 'death' && s !== 'dead' && s !== 'gone' && s !== 'fade'; }
    function figH(f) { return f && f.h.height > 0 ? f.h.height * (f.h.object3D.scale.y || 1) : (f && f.kind === 'foe' ? 0.74 * (f.sizeK || 1) : 0.86); }
    function figR(f) { return f && f.h.height > 0 ? Math.max(0.15, f.h.radius * (f.h.object3D.scale.x || 1)) : (f && f.kind === 'foe' ? 0.32 * (f.sizeK || 1) : 0.3); }
    function foeX(f) { return Math.max(1.15, Math.min(2.8, 0.55 + figR(f) * 0.95 + 0.3)); }

    function setHero(spec) {
      var look = heroLook(spec), key = JSON.stringify(look);
      if (key === heroKey) return;
      heroKey = key;
      var f = mkFig('hero', look);
      if (!f) return;
      if (!hero) { hero = f; return; }
      // the new look swaps in once it is built (the old one stays up meanwhile)
      f.h.object3D.visible = false;
      if (heroNext) dropFig(heroNext);
      heroNext = f;
      f.onReady = function () {
        if (heroNext !== f) return;
        var old = hero; hero = f; heroNext = null; f.h.object3D.visible = true;
        if (heroDown) { f.h.play('death', { dmg: 5, maxHp: 10 }); f.busyTo = Tm + 1e9; }
        dropFig(old);
      };
    }

    function foeKey(v) { return v ? [v.name, v.lvl, v.elite ? 1 : 0, v.maxHp].join('|') : ''; }
    function foeEntry(v) {
      if (!v.extras && v.roster && D3.ROSTERS[v.roster]) {
        var e = D3.ROSTERS[v.roster][v.lvl - 1];
        if (e && e.nm === v.name) return e;
        var list = D3.ROSTERS[v.roster];
        for (var i = 0; i < list.length; i++) if (list[i].nm === v.name) return list[i];
      }
      return v.name;
    }
    function spawnFoe(v, walk) {
      if (foe) removeFoe(true);
      var entry = foeEntry(v);
      var f = mkFig('foe', entry, { boss: !!v.elite });
      if (!f) return;
      f.key = foeKey(v); f.v = v; f.sizeK = v.sizeK || 1; f.elite = !!v.elite;
      f.undead = !!(entry && entry.undead) || /mummy|wraith|lich|ghoul|wight|vampire/.test(v.name);
      f.x = foeX(f) + (walk ? 3.4 : 0); f.z = 0;
      f.h.object3D.rotation.y = -Math.PI / 2 + FACE;
      f.h.object3D.position.set(f.x, 0, 0);
      if (walk) { f.walk = { t0: Tm, dur: 2.3 }; f.h.play('walk'); }
      foe = f; deadKey = null;
    }
    // the foe leaves: dropped at once (a new one comes), or walks off to the right and fades (the hero fell, the task changed)
    function removeFoe(now) {
      var f = foe; foe = null; if (!f) return;
      if (now || !f.ready) { dropFig(f); return; }
      f.leaving = { t0: Tm }; f.h.play('walk'); f.h.object3D.rotation.y = Math.PI / 2 - 0.3;
      corpses.push(f);
    }
    function killFoe(f) {
      if (!f || f.dead) return;
      if (foe === f) foe = null;
      f.walk = null; f.dying = true;
      if (!f.ready || f.h.height <= 0) { dropFig(f); return; }
      f.h.play('death', { dmg: f.elite ? 9 : 6, maxHp: 10 });
      f.fadeAt = Tm + 2.0;
      corpses.push(f);
      while (corpses.length > 3) dropFig(corpses.shift());
    }

    // ------------------------------------------------------------- the place
    function setContext(c) {
      var key = c.mode === 'fight' ? 'f:' + c.zone : 'w:' + c.trade + ':' + (c.tier || 1);
      if (key === ctxKey) return;
      ctxKey = key; ctx = c;
      var reg = c.mode === 'fight' ? ZONE_REGION[c.zone] || 'beast' : WORK_REGION[c.trade] || 'construct';
      if (reg !== region) {
        region = reg;
        var B = LIGHT[reg] || LIGHT.dungeon;
        L.hemi.color.setHex(B.hemi[0]); L.hemi.groundColor.setHex(B.hemi[1]); L.hemi.intensity = B.hemi[2];
        L.key.color.setHex(B.key[0]); L.key.intensity = B.key[1]; L.rim.color.setHex(B.rim[0]); L.rim.intensity = B.rim[1];
        if (L.torch) { L.torch.intensity = B.torch; L.torch.visible = B.torch > 0.05; }
        if (SC) SC.setRegion(reg);
      }
      if (SC) SC.setHazard(c.mode === 'fight' ? (ZONE_HAZARD[c.zone] || 0) : (WORK_HAZARD[c.trade] || 0));
      setStation(c.mode === 'work' && c.trade === 'mining' ? c.tier || 1 : 0);
      if (c.mode === 'work') { if (foe) removeFoe(true); while (corpses.length) dropFig(corpses.pop()); }
    }
    // the ore rock the hero mines: one of the land's boulders with the tier's crystals growing out of it
    function setStation(tier) {
      if (station && station.tier === tier) return;
      if (station) { scene.remove(station.g); station.g.traverse(function (m) { if (m.geometry && m.userData.own) m.geometry.dispose(); if (m.material && m.userData.own) m.material.dispose(); }); station = null; }
      if (!tier) return;
      var O = ORE[tier - 1], g = new T.Group();
      var rock = D3.scenery.boulder(0.34, 70 + tier, { color: O.rock });
      rock.scale.set(1.15, 0.85, 1); rock.position.y = 0.1; rock.castShadow = rock.receiveShadow = true; g.add(rock);
      var mat = new T.MeshStandardMaterial({ color: O.col, emissive: O.emi, roughness: O.rough, metalness: O.metal });
      var spots = [[-0.12, 0.3, 0.15, 0.3, 0.4], [0.1, 0.34, 0.1, -0.4, 0.2], [0.02, 0.36, -0.12, 0.2, -0.5], [0.22, 0.2, 0.18, -0.9, 0.6], [-0.25, 0.18, -0.05, 0.9, -0.3], [0.15, 0.28, -0.2, -0.3, -0.7]];
      for (var i = 0; i < spots.length; i++) {
        var s = spots[i], geo = D3.scenery.crystal(), m = new T.Mesh(geo, mat);
        m.userData.own = true; m.position.set(s[0], s[1], s[2]); m.rotation.set(s[3], i * 1.1, s[4]); m.scale.setScalar(1.1 + (i % 3) * 0.35);
        m.castShadow = true; g.add(m);
      }
      g.position.set(0.8, 0, 0.1);
      scene.add(g);
      station = { tier: tier, g: g };
    }

    // ------------------------------------------------------------- text over the canvas
    var texts = [];
    function project(x, y, z) {
      tmpV.set(x, y, z).project(cam);
      return [(tmpV.x + 1) / 2 * box.clientWidth, (1 - tmpV.y) / 2 * box.clientHeight, tmpV.z];
    }
    function at(f, k) {
      if (!f) return null;
      var p = f.h.object3D.position;
      return { x: p.x, y: figH(f) * (k == null ? 1 : k) + (f.h.lift || 0), z: p.z };
    }
    // a floating line: cls 'dmg' | 'crit' | 'hurt' | 'miss' | 'heal' | 'xp' | 'coin' | 'item r0..r4' | 'call' | 'bleed' | 'gain'
    function float(where, text, cls, o) {
      if (!where) return;
      o = o || {};
      var el = document.createElement('div');
      el.className = 'fnum ' + cls; el.textContent = text;
      overlay.appendChild(el);
      var jx = o.jx != null ? o.jx : (Math.random() - 0.5) * 0.25;
      texts.push({ el: el, w: { x: where.x + jx, y: where.y, z: where.z }, t0: Tm, life: o.life || (cls.indexOf('crit') >= 0 ? 1.5 : 1.15), rise: o.rise || 46, dy: o.dy || 0 });
      while (texts.length > 48) { var old = texts.shift(); old.el.remove(); }
    }
    function banner(text, sub, cls) {
      var el = document.createElement('div'); el.className = 'banner ' + (cls || '');
      el.innerHTML = '<b></b><span></span>';
      el.firstChild.textContent = text; el.lastChild.textContent = sub || '';
      overlay.appendChild(el);
      setTimeout(function () { el.classList.add('out'); }, 2200);
      setTimeout(function () { el.remove(); }, 2900);
    }
    function updateTexts() {
      for (var i = texts.length - 1; i >= 0; i--) {
        var t = texts[i], u = (Tm - t.t0) / t.life;
        if (u >= 1) { t.el.remove(); texts.splice(i, 1); continue; }
        var p = project(t.w.x, t.w.y, t.w.z);
        var y = p[1] - 14 - t.rise * (1 - Math.pow(1 - u, 2)) + t.dy;
        var sc = t.el.classList.contains('crit') ? (u < 0.12 ? 0.6 + u / 0.12 * 0.7 : 1.3 - Math.min(0.3, (u - 0.12) * 1.2)) : 1;
        t.el.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%) scale(' + sc.toFixed(3) + ')';
        t.el.style.opacity = u < 0.7 ? 1 : (1 - (u - 0.7) / 0.3).toFixed(3);
      }
    }

    // ------------------------------------------------------------- blows
    function later(when, fn) { sched.push({ at: when, fn: fn }); }
    function play(f, clip, o2) {
      if (!f || !f.ready || !alive(f)) return 0;
      var an = f.h.anims || [];
      if (an.indexOf(clip) < 0) clip = 'attack';
      var d = f.h.play(clip, o2);
      f.busyTo = Tm + d + 0.05;
      return clip === 'cast' ? Math.min(0.45, d * 0.5) : f.h.hitTime(clip);
    }
    function heroStrike(off) {
      if (!hero || !hero.ready || !alive(hero)) return 0.15;
      if (off && Tm < hero.busyTo) return 0.15;   // (the off-hand's quick stab during a main-hand swing: no clip of its own)
      if (Tm < hero.busyTo) return Math.max(0.05, hero.busyTo - Tm - 0.2);
      return play(hero, 'attack');
    }
    function heroShot(e) {
      var rel = Tm < (hero ? hero.busyTo : 0) ? 0.1 : play(hero, 'attack');
      var flight = 0.22;
      later(Tm + rel, function () { fireArrow(flight, e.special === 'Aimed Shot'); });
      return rel + flight;
    }
    function fireArrow(dur, aimed) {
      if (!hero || !foe) return;
      var a = null;
      for (var i = 0; i < arrows.length; i++) if (!arrows[i].busy) { a = arrows[i]; break; }
      if (!a) { if (arrows.length >= 8) return; var g = D3.projectile('arrow'); if (!g) return; g.scale.setScalar(1.2); scene.add(g); a = { g: g }; arrows.push(a); }
      var hp = hero.h.object3D.position, fp = foe.h.object3D.position;
      a.busy = true; a.t0 = Tm; a.dur = dur; a.aimed = aimed; a.g.visible = true;
      a.from = new T.Vector3(hp.x + 0.25, figH(hero) * 0.66, hp.z);
      a.to = new T.Vector3(fp.x - figR(foe) * 0.4, figH(foe) * 0.55 + (foe.h.lift || 0), fp.z);
    }
    function updateArrows() {
      for (var i = 0; i < arrows.length; i++) {
        var a = arrows[i]; if (!a.busy) continue;
        var u = (Tm - a.t0) / a.dur;
        if (u >= 1) { a.busy = false; a.g.visible = false; continue; }
        var x = a.from.x + (a.to.x - a.from.x) * u, y = a.from.y + (a.to.y - a.from.y) * u + Math.sin(u * Math.PI) * 0.08, z = a.from.z + (a.to.z - a.from.z) * u;
        a.g.position.set(x, y, z);
        tmpV.set(a.to.x - a.from.x, (a.to.y - a.from.y) + Math.cos(u * Math.PI) * 0.25, a.to.z - a.from.z).normalize();
        D3.aim(a.g, tmpV);
        if (a.aimed) BU.burst(x, y, z, 0xffd878, 3, 0.2);
      }
    }
    function heroCast(e) {
      if (!hero || !foe || !hero.ready) return 0.4;
      if (Tm >= hero.busyTo) play(hero, 'cast');
      var r = FX && foe.ready ? FX.cast('fireball', hero.h, foe.h, { fromHeight: figH(hero) * 0.8 }) : null;
      var d = r ? r.hitAt : 0.45;
      if (e.special === 'Cinderfall') {
        var f = foe;
        later(Tm + d, function () {
          if (FX && f && f.ready && !f.dead) FX.cast('rage', f.h, null, { duration: 1.3 });
          var p = at(f, 0.5); if (p) { BU.burst(p.x, p.y, p.z, 0xff7a20, 60, 1.4); BU.burst(p.x, 0.1, p.z, 0xffc060, 30, 0.9); }
          shake = Math.max(shake, 7);
        });
      }
      return d;
    }
    function foeStrike() {
      if (!foe || !foe.ready || !alive(foe) || foe.walk) return 0.1;
      if (Tm < foe.busyTo) return 0.1;
      var an = foe.h.anims || [], clip = an.indexOf('breath') >= 0 && Math.random() < 0.25 ? 'breath' : 'attack';
      return play(foe, clip);
    }
    function blowAt(who, e) { var Lw = last[who]; return Lw && Math.abs(Lw.t - e.t) < 1e-6 ? Math.max(Tm, Lw.at) : Tm; }
    function showHit(e) {
      var tgt = e.target === 'foe' ? foe : hero;
      if (!tgt || tgt.dead) return;
      var p = at(tgt, 0.72);
      if (e.type === 'miss') { float(p, 'Miss', 'miss'); return; }
      var big = e.type === 'crit';
      if (e.target === 'foe') {
        float(p, big ? e.amount + '!' : String(e.amount), big ? 'crit' : (e.hand === 'off' ? 'dmg off' : 'dmg'));
        var bp = at(tgt, 0.55); BU.burst(bp.x - figR(tgt) * 0.3, bp.y, bp.z + 0.1, tgt.undead ? 0xbdb6a0 : 0x8a1010, big ? 26 : 12, big ? 1.1 : 0.7);
        if (big) shake = Math.max(shake, 5);
      } else {
        float(p, (e.type === 'block' ? 'Blocked ' : '-') + e.amount, e.type === 'block' ? 'block' : 'hurt');
        if (e.veil > 0) float(at(tgt, 0.95), 'Veil -' + Math.round(e.veil) + ' mana', 'veil', { jx: 0.2 });
        var hp2 = at(tgt, 0.6); BU.burst(hp2.x + 0.12, hp2.y, hp2.z + 0.1, e.type === 'block' ? 0xffe8b0 : 0x8a1010, e.type === 'block' ? 14 : 10, 0.7);
      }
      if (tgt.ready && alive(tgt) && Tm - tgt.flashAt > 0.25) { tgt.flashAt = Tm; tgt.h.play('hurt', { strength: big ? 1 : 0.7 }); }
    }

    // ------------------------------------------------------------- events
    function onEvent(e) {
      counts[e.type] = (counts[e.type] || 0) + 1;
      var d, f;
      switch (e.type) {
        case 'spawn': spawnFoe(e.foe, true); break;
        case 'approach': if (foe && foe.walk) foe.walk.dur = Math.max(0.5, e.dur - 0.2); break;
        case 'engage': if (foe && foe.walk) { foe.walk = null; foe.x = foeX(foe); if (foe.ready && alive(foe)) foe.h.play('idle'); } break;
        case 'swing':
          if (e.who === 'hero') {
            d = e.hand === 'shot' ? heroShot(e) : heroStrike(e.hand === 'off');
            last.hero = { t: e.t, at: Tm + d };
          } else { d = foeStrike(); last.foe = { t: e.t, at: Tm + d }; }
          break;
        case 'cast': d = heroCast(e); last.hero = { t: e.t, at: Tm + d }; break;
        case 'special': special(e); break;
        case 'hit': case 'crit': case 'miss': case 'block':
          (function (ev) { later(blowAt(ev.who, ev), function () { showHit(ev); }); })(e);
          break;
        case 'stagger': f = foe; later(blowAt('hero', e) + 0.05, function () { float(at(f, 1.0), 'Staggered', 'call small'); }); break;
        case 'bleed': f = foe; if (f) { float(at(f, 0.6), String(e.amount), 'bleed'); var bp = at(f, 0.45); BU.burst(bp.x, bp.y, bp.z + 0.1, 0x9a0808, 8, 0.4); } break;
        case 'eat':
          float(at(hero, 0.8), '+' + e.amount, 'heal');
          if (FX && hero && hero.ready && alive(hero)) FX.cast('heal', hero.h, hero.h);
          break;
        case 'foeDeath':
          f = foe; deadKey = foeKey(e.foe);
          d = blowAt('hero', e);
          last.death = d;
          later(d + 0.04, function () { killFoe(f); });
          break;
        case 'xp': later((last.death || Tm) + 0.35, function () { float(at(hero, 1.05), '+' + e.amount + ' XP', 'xp', { jx: 0 }); }); break;
        case 'levelUp':
          later((last.death || Tm) + 0.7, function () {
            banner('Level ' + e.level, 'Your hero grows stronger', 'lvl');
            if (FX && hero && hero.ready && alive(hero)) FX.cast('smite', hero.h, hero.h);
            var p = at(hero, 0.1); if (p) BU.burst(p.x, 0.1, p.z, 0xffd27a, 50, 1.2);
          });
          break;
        case 'loot':
          (function (ev, cf, when) {
            later(when + 0.6, function () {
              var p = cf ? { x: cf.h.object3D.position.x, y: 0.55, z: cf.h.object3D.position.z } : at(hero, 1);
              if (ev.coins) float(p, '+' + ev.coins + ' coins', 'coin', { jx: -0.1 });
              var gl = o.text ? o.text({ type: 'lootGoods', goods: ev.goods }) : null;
              if (gl) later(Tm + 0.25, function () { float(p, gl, 'gain', { jx: 0.15, dy: -24 }); });
              if (ev.item) later(Tm + 0.5, function () { float(p, ev.item.name + (ev.item.to === 'worn' ? ' (worn)' : ev.item.to === 'sold' ? ' (sold)' : ''), 'item r' + ev.item.rar, { life: 2.2, rise: 60, jx: 0 }); BU.burst(p.x, 0.3, p.z, 0xffe7a0, 24, 0.8); });
            });
          })(e, corpses[corpses.length - 1] || null, last.death || Tm);
          break;
        case 'heroDefeat':
          d = blowAt('foe', e);
          later(d + 0.05, function () { heroDie(); });
          break;
        case 'recover': riseAt = Tm + Math.max(1, e.dur - 1.0); break;
        case 'gatherStart': case 'craftStart': workPeriod = e.dur; if (workT <= 0 || workT > e.dur) workT = Math.min(0.4, e.dur * 0.2); break;
        case 'gather': case 'craft':
          (function (ev) {
            var s = o.text ? o.text(ev) : null;
            var p = station ? { x: 0.8, y: 0.7, z: 0.1 } : ctx.trade === 'fishing' ? { x: FISH.x, y: 0.5, z: FISH.z } : at(hero, 1.0);
            if (s) float(p, s, ev.burnt ? 'miss' : ev.item ? 'item r' + ev.item.rar : 'gain', { life: ev.item ? 2.0 : 1.4, jx: 0 });
          })(e);
          break;
        case 'tradeLevel': banner((o.text ? o.text(e) : e.trade) || e.trade, 'Level ' + e.level, 'trade'); break;
      }
    }
    function special(e) {
      var n = e.name;
      if (n === 'Bleed') { if (foe) float(at(foe, 1.08), 'Bleeding', 'call small red'); return; }
      // (the callout between the two, at the hero's shoulder: over the head it ran into the bars on a near camera)
      var hp0 = at(hero, 0.92); if (hp0) { hp0.x += 0.5; float(hp0, n, 'call', { jx: 0, life: 1.4, rise: 26 }); }
      var f = foe;
      if (n === 'Shield Slam') {
        later(Tm + 0.17, function () {
          if (FX && hero && hero.ready && alive(hero)) FX.cast('warcry', hero.h, null);
          shake = Math.max(shake, 6);
          var p = at(f, 0.5); if (p) BU.burst(p.x - 0.2, p.y, p.z, 0xfff0c0, 30, 1.2);
        });
      } else if (n === 'Opening Strike') {
        if (FX && hero && hero.ready && f && f.ready) FX.cast('backstab', hero.h, f.h);
      } else if (n === 'Aimed Shot') {
        var p = at(hero, 0.7); if (p) BU.burst(p.x + 0.2, p.y, p.z, 0xffe08a, 16, 0.5);
      }
    }
    function heroDie() {
      if (!hero) return; heroDown = true;
      if (hero.ready) { hero.h.play('death', { dmg: 5, maxHp: 10 }); hero.busyTo = Tm + 1e9; }
      else hero.onReady = function () { if (heroDown) { hero.h.play('death', { dmg: 5, maxHp: 10 }); hero.busyTo = Tm + 1e9; } };
      if (foe) removeFoe(false);
      float(at(hero, 0.9), 'Defeated', 'call red', { jx: 0, life: 2.4, rise: 20 });
    }
    function heroRise() {
      heroDown = false; riseAt = 0; if (!hero) return;
      hero.onReady = null;
      if (hero.ready) { hero.h.reset(); hero.busyTo = Tm + hero.h.play('spawn'); hero.h.object3D.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); }
    }

    // ------------------------------------------------------------- sync with view()
    function sync(v) {
      phase = v.phase;
      if (ctx.mode === 'fight') {
        if (v.foe && v.foe.hp > 0 && (!foe || foe.key !== foeKey(v.foe)) && foeKey(v.foe) !== deadKey) spawnFoe(v.foe, v.phase === 'approach');
        // (the foe gone from the rules with no event seen - a step taken without the scene: it died, or it won and leaves)
        if (!v.foe && foe && !foe.walk) { if (v.phase === 'rest' || v.phase === 'loot') killFoe(foe); else removeFoe(false); }
      } else if (foe) removeFoe(true);
      if (v.phase === 'recover' && !heroDown && !sched.length) heroDie();
      if (v.phase !== 'recover' && heroDown && !sched.length) heroRise();
    }

    // ------------------------------------------------------------- camera
    function subjects() {
      var list = [];
      var hp = heroPos();
      list.push({ x: hp.x, z: hp.z, H: figH(hero) + 0.12, r: 0.32 });
      if (ctx.mode === 'fight') {
        var f = foe || corpses.filter(function (c) { return c.dying; }).pop();
        var fx = f ? foeX(f) : 1.6;
        list.push({ x: fx, z: 0, H: f ? figH(f) + (f.h.lift || 0) : 0.8, r: f ? figR(f) : 0.35 });
      } else if (ctx.trade === 'fishing') {
        list.push({ x: FISH.x, z: FISH.z, H: 0.3, r: 0.5 });
      } else list.push({ x: 0.9, z: 0.1, H: 0.7, r: 0.4 });
      return list;
    }
    function heroPos() {
      if (ctx.mode === 'work' && ctx.trade === 'fishing') return { x: 0.1, z: -1.9, rot: Math.atan2(FISH.x - 0.1, FISH.z + 1.9) };
      return { x: 0, z: HERO_Z, rot: Math.PI / 2 - FACE };
    }
    function camAt(c, D) {
      var yaw = c.yaw, cp = Math.cos(PITCH);
      cam.position.set(c.cx + Math.sin(yaw) * D * cp, c.ly + D * Math.sin(PITCH), c.cz + Math.cos(yaw) * D * cp);
      cam.lookAt(c.cx, c.ly, c.cz);
      cam.updateMatrixWorld(true);
    }
    function fits(c, D, S) {
      camAt(c, D);
      for (var i = 0; i < S.length; i++) {
        var s = S[i];
        var pts = [[s.x - s.r, 0, s.z + s.r * 0.6], [s.x + s.r, 0, s.z + s.r * 0.6], [s.x - s.r, s.H, s.z], [s.x + s.r, s.H, s.z]];
        for (var j = 0; j < 4; j++) {
          tmpV.set(pts[j][0], pts[j][1], pts[j][2]).project(cam);
          var X = (tmpV.x + 1) / 2, Y = (1 - tmpV.y) / 2;
          if (X < SAFE.x0 || X > SAFE.x1 || Y < SAFE.y0 || Y > SAFE.y1) return false;
        }
      }
      return true;
    }
    function camUpdate(dt) {
      var w = box.clientWidth, h = box.clientHeight;
      cam.aspect = w / Math.max(1, h); cam.fov = FOV; cam.updateProjectionMatrix();
      var S = subjects(), x0 = 1e9, x1 = -1e9, z = 0, H = 0;
      for (var i = 0; i < S.length; i++) { x0 = Math.min(x0, S[i].x - S[i].r); x1 = Math.max(x1, S[i].x + S[i].r); z += S[i].z; H = Math.max(H, S[i].H); }
      var want = { cx: (x0 + x1) / 2, cz: z / S.length, ly: Math.min(H, 1.6) * 0.42, yaw: 0.1 + 0.07 * Math.sin(Tm * 0.11) };
      var lo = 2.2, hi = 40;
      if (fits(want, lo, S)) hi = lo;
      else for (var k = 0; k < 16; k++) { var m = (lo + hi) / 2; if (fits(want, m, S)) hi = m; else lo = m; }
      want.D = hi;
      if (!camS) camS = { cx: want.cx, cz: want.cz, ly: want.ly, D: want.D, yaw: want.yaw };
      var a = 1 - Math.exp(-dt * 2.2);
      camS.cx += (want.cx - camS.cx) * a; camS.cz += (want.cz - camS.cz) * a; camS.ly += (want.ly - camS.ly) * a; camS.D += (want.D - camS.D) * a; camS.yaw = want.yaw;
      // a slow breath in and out
      camAt(camS, camS.D * (1 + 0.015 * Math.sin(Tm * 0.23)));
      if (shake > 0.3) { cam.position.x += (Math.random() - 0.5) * shake * 0.004 * camS.D; cam.position.y += (Math.random() - 0.5) * shake * 0.004 * camS.D; cam.updateMatrixWorld(true); }
      shake *= Math.exp(-dt * 12);
      return camS;
    }

    // ------------------------------------------------------------- elite ring
    function eliteRing() {
      var want = foe && foe.elite && !foe.walk && foe.ready && alive(foe);
      if (want && !ering) {
        var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d');
        var g = x.createRadialGradient(64, 64, 30, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.2)'); g.addColorStop(0.78, 'rgba(255,255,255,1)'); g.addColorStop(0.86, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        var geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
        ering = new T.Mesh(geo, new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: 0xffa040, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
        ering.renderOrder = 1; scene.add(ering);
      }
      if (!ering) return;
      ering.visible = !!want; if (!want) return;
      var r = Math.max(0.7, figR(foe) * 2.2 + 0.35); ering.scale.set(r, 1, r);
      ering.position.set(foe.h.object3D.position.x, 0.02, 0);
      ering.material.opacity = 0.7 + Math.sin(Tm * 2.2) * 0.15;
    }

    // ------------------------------------------------------------- frame
    var lay = { w: 0, h: 0, pr: 0 };
    function frame(dt) {
      if (disposed) return false;
      dt = Math.min(0.25, Math.max(0, dt));
      Tm += dt;
      var w = box.clientWidth, h = box.clientHeight, pr = Math.min(2, window.devicePixelRatio || 1);
      if (w < 10 || h < 10) return false;
      if (w !== lay.w || h !== lay.h || pr !== lay.pr) { lay.w = w; lay.h = h; lay.pr = pr; R.setPixelRatio(pr); R.setSize(w, h, false); }
      // what is due
      if (sched.length) {
        sched.sort(function (a, b) { return a.at - b.at; });
        while (sched.length && sched[0].at <= Tm) { var s = sched.shift(); try { s.fn(); } catch (e) { console.warn('scene: ' + (e && e.message || e)); } }
      }
      if (riseAt && Tm >= riseAt) heroRise();
      // the hero
      if (hero) {
        var hp = heroPos(), ho = hero.h.object3D;
        ho.position.set(hp.x, 0, hp.z);
        var da = Math.atan2(Math.sin(hp.rot - ho.rotation.y), Math.cos(hp.rot - ho.rotation.y));
        ho.rotation.y += da * (1 - Math.exp(-dt * 8));
        hero.h.update(dt);
        // working: a stroke at the rock or the anvil, a cast of the harpoon, a turn of the food over the fire
        if (ctx.mode === 'work' && (phase === 'gather' || phase === 'craft') && hero.ready && alive(hero) && !heroDown) {
          workT -= dt;
          if (workT <= 0 && Tm >= hero.busyTo) {
            var tr = ctx.trade, per = tr === 'mining' || tr === 'smithing' ? workPeriod / 2 : workPeriod;
            workT = Math.max(0.9, per);
            var ht = play(hero, tr === 'cooking' ? 'cast' : 'attack');
            later(Tm + ht, function () {
              if (tr === 'mining') BU.burst(0.62, 0.32, 0.18, ORE[(ctx.tier || 1) - 1].col, 18, 0.9);
              else if (tr === 'smithing') BU.burst(0.75, 0.45, 0.2, 0xffb040, 26, 1.3);
              else if (tr === 'fishing') BU.burst(FISH.x, -0.05, FISH.z, 0xbcd8e0, 26, 0.9);
              else BU.burst(0.78, 0.75, 0.12, 0xff9a40, 14, 0.5);
            });
          }
        }
      }
      if (heroNext) heroNext.h.update(dt);
      // the foe
      if (foe) {
        var fo = foe.h.object3D, fxp = foeX(foe);
        if (foe.walk) {
          var u = Math.min(1, (Tm - foe.walk.t0) / foe.walk.dur);
          foe.x = fxp + 3.4 * (1 - u) * (1 - u * 0.15);
          if (u >= 1) { foe.walk = null; if (foe.ready && alive(foe)) foe.h.play('idle'); }
          else if (foe.ready && foe.h.loop !== 'walk' && foe.h.state !== 'attack') foe.h.play('walk');
        } else foe.x += (fxp - foe.x) * (1 - Math.exp(-dt * 6));
        fo.position.set(foe.x, 0, 0);
        foe.h.update(dt);
      }
      for (var i = corpses.length - 1; i >= 0; i--) {
        var c = corpses[i], co = c.h.object3D;
        if (c.leaving) {
          var lu = Tm - c.leaving.t0; co.position.x += dt * 1.4;
          if (lu > 2.2 && !c.fadeAt) { c.fadeAt = Tm; }
        }
        if (c.fadeAt && Tm >= c.fadeAt && !c.faded) { c.faded = true; if (c.h.state === 'dead' || c.h.state === 'death') c.h.play('fade'); else { dropFig(c); } }
        c.h.update(dt);
        if (c.dead || c.h.state === 'gone') { dropFig(c); corpses.splice(i, 1); }
      }
      eliteRing();
      // camera, lights, the place
      var cs = camUpdate(dt);
      target.position.set(cs.cx, 0, cs.cz); target.updateMatrixWorld();
      L.key.position.copy(keyDir).multiplyScalar(8).add(target.position);
      sun.position.copy(sunDir).multiplyScalar(10).add(target.position);
      var sc = sun.shadow.camera, Rr = 6; sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 0.5; sc.far = 24; sc.updateProjectionMatrix();
      if (L.torch) L.torch.position.set(cs.cx - 1.8, 1.6, cs.cz + 1.4);
      if (SC) {
        SC.frame(dt, { camera: cam, D0: cs.D, e: cam.position.y, cx: cs.cx }, R);
        floor.visible = !SC.ready;
        scene.background = SC.background;
        if (SC.ready && !lay.warmed) { lay.warmed = true; if (FX) FX.warm(R); }
        if (!SC.ready) lay.warmed = false;
      }
      updateArrows();
      BU.update(dt);
      if (FX) FX.update(dt);
      if (R.getContext().isContextLost()) return false;
      R.render(scene, cam);
      updateTexts();
      var now = performance.now(); fps.n++; if (!fps.t) fps.t = now; if (now - fps.t >= 1000) { fps.v = fps.n * 1000 / (now - fps.t); fps.n = 0; fps.t = now; }
      return true;
    }

    // a new game: what the last hero left in the scene goes
    function reset() {
      if (foe) removeFoe(true); while (corpses.length) dropFig(corpses.pop());
      sched.length = 0; counts = {}; last = { hero: null, foe: null }; deadKey = null; riseAt = 0;
      for (var i = 0; i < texts.length; i++) texts[i].el.remove(); texts.length = 0;
      if (heroDown && hero) { heroDown = false; if (hero.ready) { hero.h.reset(); hero.busyTo = 0; } }
      heroDown = false;
    }

    var API = {
      setHero: setHero,
      reset: reset,
      setContext: setContext,
      sync: sync,
      events: function (list) { for (var i = 0; i < list.length; i++) { try { onEvent(list[i]); } catch (e) { console.warn('scene event ' + list[i].type + ': ' + (e && e.stack || e)); } } },
      frame: frame,
      project: project,
      get renderer() { return R; }, get camera() { return cam; }, get scene() { return scene; },
      info: function () {
        var ri = R.info;
        var fig = function (f) { return f ? { name: f.h.name, state: f.h.state, ready: f.ready, model: f.h.model, kit: f.h.kit, height: +f.h.height.toFixed(2), x: +f.h.object3D.position.x.toFixed(2) } : null; };
        return {
          region: region, ctx: ctx, sceneryReady: SC ? SC.ready : false, scenery: SC ? SC.info() : null,
          hero: fig(hero), heroPending: !!heroNext, foe: fig(foe), corpses: corpses.length, heroDown: heroDown, counts: Object.assign({}, counts),
          texts: texts.length, fps: +fps.v.toFixed(1), camD: camS ? +camS.D.toFixed(2) : 0,
          renderer: { calls: ri.render.calls, triangles: ri.render.triangles, programs: ri.programs ? ri.programs.length : 0 }
        };
      },
      dispose: function () {
        if (disposed) return; disposed = true;
        dropFig(hero); dropFig(heroNext); dropFig(foe); corpses.forEach(dropFig);
        if (FX) FX.dispose(); if (SC) SC.dispose(); BU.dispose(); L.dispose();
        try { R.dispose(); R.forceContextLoss(); } catch (e) { /* ignore */ }
        canvas.remove(); overlay.remove();
      }
    };
    return API;
  }

  window.AFKScene = { available: available, create: create, heroLook: heroLook };
})();
