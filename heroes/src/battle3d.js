/* Depthcrawl Heroes - src/battle3d.js : the tactical battle drawn in 3D with Depthcrawl's own creatures.

   One global: DHBattleView. Needs THREE (vendor/three.min.js), DC3D (m3d.js) and the rule files (DH.battle).

   DHBattleView.open(container, battle, opts) -> Promise<result | null>
       container  an element; the view fills it (position:relative is set on it when it is static).
       battle     a DH.battle battle object (R.startBattle(st) or B.create(...)), at its start (b.startEvents not yet
                  played). The view drives it to the end: B.act for the human sides, B.aiAct for the rest.
       opts = {
         humanSides: ['attacker'|'defender', ...]  the sides the player commands (default: the sides with ai:false)
         terrain:    'grass'|'deadland'|'lava'|'rough'|'forest'|'sand'|'rock'|'snow'|'swamp' (default b.map.terrain,
                     else grass): the ground, light, obstacles and backdrop
         heroes:     { attacker: {cls, look, name}, defender: {...} }  the figures beside the field (default: the class
                     of b.sides[i].hero.cls; a side with no hero has no figure). look: a DC3D look object (optional)
         sideNames:  ['Your army', 'Neutral']        (default b.sides[i].name)
         sideColors: ['#c23b2e', '#2f6fc4']          plate and ring colours
         onLog(text) every combat log line
         auto:       true: start with Auto on (the AI plays the human sides too)
         speed:      1 | 2 | 4 (default: the last one chosen, kept in localStorage 'dh_battle_speed')
         endScreen:  false: resolve at once when the battle ends, without the victory screen
         keepOpen:   true: leave the view up after the end screen's Continue (call close() yourself)
         modelBase:  passed to DC3D.setModelBase before the first figure (default: leave DC3D's own)
       }
       Resolves with B.result(b) when the battle is over and the player pressed Continue (or at once with
       endScreen:false). The caller then runs R.resolveBattle(st, b). Resolves null if close() is called first.
   DHBattleView.close()        tears the view down now (WebGL context, figures, DOM); a pending open() resolves.
   DHBattleView.isOpen()       true while a view is up.
   DHBattleView.state()        debug/test info: { phase, round, active, human, figures:[{id, side, hex, x, z, count,
                               alive, scale, height}], busy, speed, auto, camera:{yaw, pitch, dist} }
   DHBattleView.hexToScreen(hex) -> {x, y} CSS px in the container (tests use it to click hexes)
   DHBattleView.stackToScreen(id) -> {x, y} the stack's body in CSS px

   The field: 15 x 11 hexes in the engine's odd-r layout, a hex 1 unit across (x = c + (r & 1) / 2, z = r * 0.866,
   centred on the origin), the attacker on the left (-x) facing +x. One DC3D figure per stack, scaled by its size
   with the big ones clamped to about two hexes, a count plate under each. The camera looks from +z (the south) and
   turns, tilts and zooms by drag, pinch and wheel within limits.

   Controls: click or tap a lit hex to move, an enemy to attack (the side of its hex nearest the pointer picks where
   to strike from) or shoot. On a touch screen the first tap shows the move or the blow, the second confirms it.
   Wait, Defend, Spell (the hero's book, once a round), Auto, speed 1x/2x/4x and Skip (finish the animations now; it
   keeps skipping until the player has to act). Keys: W wait, D defend, S spell, A auto, space skip, Esc cancel. */
(function (root) {
  'use strict';

  var W = 15, H = 11, HR = 1 / Math.sqrt(3), ROWZ = 0.8660254, CX = 7.25, CZ = 5 * ROWZ;
  var FOV = 30;
  var SIDE_COL = ['#c8432f', '#3a78d0'];
  var SPEEDS = [1, 2, 4];

  function hexXZ(i) { var c = i % W, r = (i / W) | 0; return [c + (r & 1) * 0.5 - CX, r * ROWZ - CZ]; }
  function xzHex(x, z) {
    var r0 = Math.round((z + CZ) / ROWZ), best = -1, bd = 1e9;
    for (var r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= H) continue;
      var c0 = Math.round(x + CX - (r & 1) * 0.5);
      for (var c = c0 - 1; c <= c0 + 1; c++) {
        if (c < 0 || c >= W) continue;
        var p = hexXZ(r * W + c), d = (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z);
        if (d < bd) { bd = d; best = r * W + c; }
      }
    }
    return bd < HR * HR * 1.02 ? best : -1;
  }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function angLerp(a, b, k) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * k; }
  function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ------------------------------------------------------------------ the look of each terrain
  // theme/part: DC3D.scenery.material for the ground. sky: top, horizon. hemi: sky, ground, intensity. key: colour,
  // intensity. decor: the backdrop builder. ob: what the engine's obstacles become.
  var LOOKS = {
    grass:    { theme: 'forest', part: 'floor', sky: ['#4f78a6', '#b8c7c0'], fog: 0xa4b3ac, hemi: [0xdfe8f2, 0x3a3222, 0.8], key: [0xffe0b0, 1.6], exp: 1.0,
                decor: 'meadow', ob: 'tree', grass: [0.8, 0.88, 0.66], tint: [1, 1, 1], horizon: 'trees', hcol: '#3b4a44', uv: 0.55, gk: [0.56, 0.6, 0.47] },
    forest:   { theme: 'dgForest', part: 'floor2', sky: ['#3f6a8c', '#9fb5aa'], fog: 0x7f948a, hemi: [0xd4e4dc, 0x2a2a1a, 0.72], key: [0xffe4b8, 1.45], exp: 1.0,
                decor: 'forest', ob: 'tree', grass: [0.8, 0.95, 0.7], tint: [0.85, 0.95, 0.8], horizon: 'trees', hcol: '#26352c', uv: 0.55 },
    deadland: { theme: 'dgHaunt', part: 'floor2', sky: ['#2c2f3c', '#77757a'], fog: 0x6a6870, hemi: [0xc8c8dc, 0x201820, 0.66], key: [0xd8d4ff, 1.25], exp: 1.05,
                decor: 'dead', ob: 'deadtree', grass: null, damp: 0, horizon: 'bare', hcol: '#2a2a30', uv: 0.5 },
    lava:     { theme: 'dgAsh', part: 'floor', gk: [0.95, 0.7, 0.6], sky: ['#1c0e0c', '#6a2a18'], fog: 0x4a2418, hemi: [0xffc8a0, 0x401008, 0.6], key: [0xffb070, 1.5], exp: 1.08,
                decor: 'lava', ob: 'rock', rock: '#4a4040', horizon: 'hills', hcol: '#1a0c0a', uv: 0.5 },
    rough:    { theme: 'mine', part: 'floor', sky: ['#5a7290', '#c8bca4'], fog: 0xa89c88, hemi: [0xe8e0d0, 0x302418, 0.78], key: [0xffdcaa, 1.55], exp: 1.0,
                decor: 'rough', ob: 'rock', rock: '#8a7a68', horizon: 'hills', hcol: '#4a4036', uv: 0.5 },
    sand:     { theme: 'desert', part: 'floor', sky: ['#5c8cc0', '#ecd6aa'], fog: 0xd8c49c, hemi: [0xfff0d8, 0x4a3420, 0.85], key: [0xffdca0, 1.6], exp: 0.86,
                decor: 'sand', ob: 'rock', rock: '#b89468', horizon: 'hills', hcol: '#8a6e4c', uv: 0.45 },
    rock:     { theme: 'dgAsh', part: 'floor', sky: ['#0e0c14', '#2a2632'], fog: 0x221e28, hemi: [0xc8c0e8, 0x14101c, 0.62], key: [0xffd8b0, 1.45], exp: 1.1,
                decor: 'cave', ob: 'rock', rock: '#6a6470', horizon: null, uv: 0.55 },
    snow:     { theme: 'tundra', part: 'floor', sky: ['#6a88b0', '#dfe8f2'], fog: 0xd2dce6, hemi: [0xeef4ff, 0x384050, 0.8], key: [0xfff2e0, 1.4], exp: 0.84,
                decor: 'snow', ob: 'rock', rock: '#a8b4c0', horizon: 'hills', hcol: '#8a98a8', uv: 0.5 },
    swamp:    { theme: 'swamp', part: 'floor', sky: ['#4a5a56', '#a2ac98'], fog: 0x8a9484, hemi: [0xd8e4cc, 0x222814, 0.7], key: [0xf0f0c4, 1.35], exp: 1.0,
                decor: 'swamp', ob: 'deadtree', grass: [0.75, 0.82, 0.6], horizon: 'trees', hcol: '#2e3a2c', uv: 0.55 }
  };

  // ranged units: what they shoot. A string is a DC3D.projectile kind; magic: a glowing bolt of that colour.
  var SHOTS = {
    duelist: 'knife', hobgoblin: 'arrow', gnoll: 'arrow', duergar: 'bolt', manticore: 'dart',
    wight: { magic: '#8fd8ff' }, mephit: { magic: '#ff8a3a' }, dryad: { magic: '#a6ff7a' }, anubis: { magic: '#ffd060' },
    frostgiant: { magic: '#c8ecff', big: true }
  };
  var SPELL_COL = { firebolt: '#ff7a2a', lightning: '#a8d8ff', heal: '#7dff9a', haste: '#7ac8ff', shield: '#e8d49a',
    slow: '#b07aff', summon: '#d8b070', meteor: '#ff6a20' };
  var BLOODLESS = /skeleton|golem|statue|colossus|ushabti|wight|mummy|xorn|treant|guardian|death knight|mephit|sand golem|ice golem/;

  // ------------------------------------------------------------------ CSS (once)
  var CSS = [
    '.dhb-root{position:absolute;inset:0;overflow:hidden;background:#0b0908;font-family:Georgia,"Times New Roman",serif;color:#eadfc8;user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}',
    '.dhb-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}',
    '.dhb-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden}',
    '.dhb-ft{position:absolute;transform:translate(-50%,-100%);font:bold 20px Georgia,serif;white-space:nowrap;text-shadow:0 2px 3px #000,0 0 6px #000;pointer-events:none}',
    '.dhb-ft.small{font-size:15px}',
    '.dhb-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;justify-content:space-between;padding:6px 8px;pointer-events:none;gap:8px}',
    '.dhb-hero{pointer-events:none;background:linear-gradient(#1c1610ee,#120e0ae0);border:1px solid #6b5326;border-radius:6px;padding:4px 8px;font-size:13px;line-height:1.3;min-width:120px;max-width:200px;box-shadow:0 2px 8px #0008}',
    '.dhb-hero b{color:#f0c860;font-weight:normal;font-size:14px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.dhb-hero .st{color:#cbb894;font-size:12px}',
    '.dhb-hero .mana{height:5px;background:#201a30;border-radius:3px;margin-top:3px;overflow:hidden}.dhb-hero .mana i{display:block;height:100%;background:linear-gradient(90deg,#4a6cff,#9ab8ff)}',
    '.dhb-order{display:flex;gap:4px;align-items:flex-end;background:#120e0ac8;border:1px solid #6b5326;border-radius:8px;padding:4px 6px;box-shadow:0 2px 10px #0009;overflow:hidden;max-width:62vw}',
    '.dhb-oi{position:relative;width:44px;height:52px;border-radius:5px;border:2px solid #444;background:#1a1612 center/cover no-repeat;flex:none}',
    '.dhb-oi.cur{width:58px;height:66px;box-shadow:0 0 10px #f0c860;border-color:#f0c860!important}',
    '.dhb-oi span{position:absolute;right:1px;bottom:0;font:bold 12px Arial,sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 3px #000}',
    '.dhb-oi.rnd{width:auto;height:auto;border:none;background:none;color:#a89470;font-size:11px;align-self:center;padding:0 2px}',
    '.dhb-log{position:absolute;left:8px;bottom:8px;max-width:46vw;font-size:13px;line-height:1.35;color:#e6d8bc;text-shadow:0 1px 2px #000;pointer-events:auto;background:#120e0aa8;border:1px solid #4a3a1c;border-radius:6px;padding:4px 8px;cursor:pointer}',
    '.dhb-log div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dhb-log div:not(:last-child){opacity:.6}',
    '.dhb-log.open{max-height:50vh;overflow:auto}.dhb-log.open div{white-space:normal}',
    '.dhb-bar{position:absolute;right:8px;bottom:8px;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:60vw}',
    '.dhb-btn{min-width:48px;min-height:46px;padding:0 12px;border-radius:6px;border:1px solid #8a6a2a;background:linear-gradient(#3a2e1c,#221a10);color:#f0dcae;font:15px Georgia,serif;cursor:pointer;box-shadow:0 2px 6px #000a;touch-action:manipulation}',
    '.dhb-btn:hover{background:linear-gradient(#4a3a22,#2a2014)}.dhb-btn:disabled{opacity:.38;cursor:default}',
    '.dhb-btn.on{border-color:#f0c860;color:#fff;box-shadow:0 0 8px #f0c86088,0 2px 6px #000a}',
    '.dhb-tip{position:absolute;pointer-events:none;background:#140f0aee;border:1px solid #8a6a2a;border-radius:6px;padding:5px 9px;font-size:13px;line-height:1.35;max-width:260px;box-shadow:0 3px 10px #000a;display:none;z-index:3}',
    '.dhb-tip b{color:#f0c860;font-weight:normal}.dhb-tip .bad{color:#ff8a70}.dhb-tip .ok{color:#9cff9a}.dhb-tip .hint{color:#a89470;font-size:12px}',
    '.dhb-banner{position:absolute;left:50%;top:22%;transform:translate(-50%,-50%);font-size:30px;color:#f0c860;text-shadow:0 2px 8px #000,0 0 18px #000;pointer-events:none;opacity:0;transition:opacity .25s;white-space:nowrap}',
    '.dhb-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:linear-gradient(#211a12f5,#15100bf5);border:1px solid #9a7a34;border-radius:10px;box-shadow:0 6px 30px #000c;padding:14px 18px;max-width:min(560px,94vw);max-height:88vh;overflow:auto;z-index:5}',
    '.dhb-panel h2{margin:0 0 8px;font-weight:normal;color:#f0c860;font-size:24px;text-align:center}',
    '.dhb-spell{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:50px;margin:4px 0;text-align:left}',
    '.dhb-spell small{color:#b8a47e;display:block;font-size:12px}.dhb-spell .mn{color:#9ab8ff;white-space:nowrap}',
    '.dhb-end h2{font-size:34px}.dhb-end .why{text-align:center;color:#b8a47e;margin-bottom:10px}',
    '.dhb-cols{display:flex;gap:16px;flex-wrap:wrap}.dhb-col{flex:1;min-width:200px}.dhb-col h3{margin:0 0 6px;font-weight:normal;font-size:16px;border-bottom:1px solid #5a4620;padding-bottom:3px}',
    '.dhb-loss{display:flex;align-items:center;gap:8px;margin:3px 0;font-size:14px}.dhb-loss i{width:36px;height:40px;border-radius:4px;background:#1a1612 center/cover no-repeat;flex:none;border:1px solid #4a3a1c}',
    '.dhb-xp{margin-top:6px;color:#9cff9a;font-size:14px}',
    '.dhb-veil{position:absolute;inset:0;background:radial-gradient(#1c1610,#060504);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;z-index:9;transition:opacity .4s}',
    '.dhb-veil .t{font-size:22px;color:#f0c860}.dhb-veil .s{font-size:13px;color:#a89470}',
    '.dhb-veil .pb{width:min(320px,70vw);height:6px;border-radius:3px;background:#2a2016;overflow:hidden}.dhb-veil .pb i{display:block;height:100%;width:0;background:linear-gradient(90deg,#8a6a2a,#f0c860);transition:width .2s}',
    '.dhb-dim{position:absolute;inset:0;background:radial-gradient(rgba(0,0,0,.25),rgba(0,0,0,.6));z-index:4;pointer-events:none}',
    '.dhb-hidden{display:none!important}',
    '@media (max-width:700px),(max-height:500px){.dhb-hero{min-width:0;max-width:34vw;font-size:11px;padding:3px 6px}.dhb-hero b{font-size:12px}.dhb-hero .st{display:none}',
    '.dhb-oi{width:34px;height:40px}.dhb-oi.cur{width:44px;height:52px}.dhb-order{max-width:56vw;padding:3px 4px;gap:3px}.dhb-log{max-width:40vw;font-size:11px}.dhb-btn{min-width:46px;min-height:46px;padding:0 8px;font-size:13px}.dhb-ft{font-size:16px}}'
  ].join('\n');
  function injectCss() {
    if (document.getElementById('dhb-style')) return;
    var s = document.createElement('style'); s.id = 'dhb-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  var cur = null;   // the open view

  // ================================================================== open
  function open(container, battle, opts) {
    if (cur) cur.close(null);
    var T = root.THREE, D3 = root.DC3D, DH = root.DH;
    if (!T || !D3 || !DH || !DH.battle) return Promise.reject(new Error('DHBattleView needs THREE, DC3D and DH.battle'));
    var view = new View(container, battle, opts || {});
    cur = view;
    return view.promise;
  }

  function View(container, b, opts) {
    var self = this;
    var T = root.THREE, D3 = root.DC3D, DH = root.DH, B = DH.battle, D = DH.data;
    self.promise = new Promise(function (res) { self._resolve = res; });
    injectCss();
    if (opts.modelBase) D3.setModelBase(opts.modelBase);
    var terrain = opts.terrain || (b.map && b.map.terrain) || 'grass';
    var LOOK = LOOKS[terrain] || LOOKS.grass;
    var human = [false, false];
    if (opts.humanSides) opts.humanSides.forEach(function (s) { human[s === 'defender' || s === 1 ? 1 : 0] = true; });
    else human = [!b.sides[0].ai, !b.sides[1].ai];
    var sideCol = opts.sideColors || SIDE_COL;
    var sideName = [0, 1].map(function (i) { return (opts.sideNames && opts.sideNames[i]) || b.sides[i].name || (i ? 'Defender' : 'Attacker'); });
    var speed = +opts.speed || +(function () { try { return localStorage.dh_battle_speed; } catch (e) { return 0; } })() || 1;
    if (SPEEDS.indexOf(speed) < 0) speed = 1;
    var auto = !!opts.auto, skipping = false, closed = false, phase = 'loading';
    var isTouch = false;
    var phone = Math.min(innerWidth, innerHeight) < 560;

    // ---------------------------------------------------------------- DOM
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    var rootEl = document.createElement('div'); rootEl.className = 'dhb-root';
    rootEl.innerHTML =
      '<canvas class="dhb-cv"></canvas><div class="dhb-fx"></div>' +
      '<div class="dhb-top"><div class="dhb-hero" data-s="0"></div><div class="dhb-order"></div><div class="dhb-hero" data-s="1"></div></div>' +
      '<div class="dhb-banner"></div><div class="dhb-tip"></div><div class="dhb-log"></div>' +
      '<div class="dhb-bar">' +
      '<button class="dhb-btn" data-a="wait" title="Wait (W)">Wait</button>' +
      '<button class="dhb-btn" data-a="defend" title="Defend (D)">Defend</button>' +
      '<button class="dhb-btn" data-a="spell" title="Spell book (S)">Spell</button>' +
      '<button class="dhb-btn" data-a="auto" title="Auto battle (A)">Auto</button>' +
      '<button class="dhb-btn" data-a="speed" title="Animation speed">1x</button>' +
      '<button class="dhb-btn" data-a="skip" title="Skip animations (Space)">Skip</button>' +
      '</div>' +
      '<div class="dhb-dim dhb-hidden"></div><div class="dhb-panel dhb-book dhb-hidden"></div><div class="dhb-panel dhb-end dhb-hidden"></div>' +
      '<div class="dhb-veil"><div class="t">Mustering the armies&hellip;</div><div class="pb"><i></i></div><div class="s"></div></div>';
    container.appendChild(rootEl);
    var $ = function (q) { return rootEl.querySelector(q); };
    var cv = $('.dhb-cv'), fxEl = $('.dhb-fx'), orderEl = $('.dhb-order'), tipEl = $('.dhb-tip'), logEl = $('.dhb-log'),
      barEl = $('.dhb-bar'), bookEl = $('.dhb-book'), endEl = $('.dhb-end'), veilEl = $('.dhb-veil'), bannerEl = $('.dhb-banner'), dimEl = $('.dhb-dim');
    var heroEls = [rootEl.querySelector('.dhb-hero[data-s="0"]'), rootEl.querySelector('.dhb-hero[data-s="1"]')];
    var btn = {}; Array.prototype.forEach.call(barEl.querySelectorAll('button'), function (x) { btn[x.getAttribute('data-a')] = x; });
    btn.speed.textContent = speed + 'x';
    function veil(text, k) { veilEl.querySelector('.s').textContent = text || ''; if (k != null) veilEl.querySelector('.pb i').style.width = Math.round(k * 100) + '%'; }

    // ---------------------------------------------------------------- renderer, scene, camera
    var R = D3.renderer({ canvas: cv, antialias: true, shadows: true, alpha: false, pixelRatio: Math.min(2, devicePixelRatio || 1) });
    R.setClearColor(new T.Color(LOOK.fog), 1);
    R.toneMappingExposure = LOOK.exp || 1;
    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(FOV, 1, 0.3, 300);
    var L = D3.lights(scene, { shadow: true, shadowSize: phone ? 1024 : 2048, shadowRadius: 11.5 });
    L.hemi.color.setHex(LOOK.hemi[0]); L.hemi.groundColor.setHex(LOOK.hemi[1]); L.hemi.intensity = LOOK.hemi[2];
    L.key.color.setHex(LOOK.key[0]); L.key.intensity = LOOK.key[1];
    L.key.position.set(7, 12, 6.5); L.key.target.position.set(0, 0, 0); scene.add(L.key.target);
    L.key.shadow.camera.far = 40; L.key.shadow.camera.updateProjectionMatrix(); L.key.shadow.bias = -0.0008; L.key.shadow.normalBias = 0.025;
    L.rim.intensity *= 0.8;
    scene.fog = new T.Fog(LOOK.fog, 30, 90);
    // two pooled point lights for spell flashes (kept in the scene at 0 so no shader is rebuilt when they light up)
    var fxLights = [0, 1].map(function () { var l = new T.PointLight(0xff8a40, 0, 6, 1.8); l.position.set(0, -50, 0); scene.add(l); return { l: l, until: 0, k0: 0, t0: 0 }; });
    if (LOOK.decor === 'cave' || LOOK.decor === 'lava') { L.rim.intensity *= 1.2; }

    var world = new T.Group(); scene.add(world);
    var sceneryGroups = [];   // released with DC3D.scenery.release
    var ownedGeo = [], ownedMat = [], ownedTex = [];
    function own(x) { if (x.isBufferGeometry) ownedGeo.push(x); else if (x.isTexture) ownedTex.push(x); else if (x.isMaterial) ownedMat.push(x); return x; }

    // sky dome (a vertical gradient, fog-free)
    (function () {
      var c = document.createElement('canvas'); c.width = 4; c.height = 256; var g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
      var fogCss = '#' + new T.Color(LOOK.fog).getHexString();
      gr.addColorStop(0, LOOK.sky[0]); gr.addColorStop(0.42, LOOK.sky[1]); gr.addColorStop(0.5, fogCss); gr.addColorStop(1, fogCss);
      g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
      var tex = own(new T.CanvasTexture(c)); tex.colorSpace = T.SRGBColorSpace;
      var geo = own(new T.SphereGeometry(200, 32, 16)), mat = own(new T.MeshBasicMaterial({ map: tex, side: T.BackSide, fog: false, depthWrite: false }));
      var m = new T.Mesh(geo, mat); m.renderOrder = -10; scene.add(m);
      if (LOOK.horizon) {
        var ht = D3.scenery.horizon(LOOK.horizon, (b.seed | 0) + 3); own(ht); ht.wrapS = T.RepeatWrapping; ht.repeat.set(3, 1);
        var hg = own(new T.CylinderGeometry(70, 70, 16, 64, 1, true)), hm = own(new T.MeshBasicMaterial({ map: ht, color: new T.Color(LOOK.hcol), transparent: true, side: T.BackSide, fog: false, depthWrite: false }));
        var hz = new T.Mesh(hg, hm); hz.position.y = 5; hz.renderOrder = -9; scene.add(hz);
      }
    })();

    // ground: the terrain's own floor stone/earth over a wide plane, a darker apron beyond the field
    var groundMat = null;
    (function () {
      try { groundMat = own(D3.scenery.material(LOOK.theme, LOOK.part, { tag: 'dhb', damp: LOOK.damp, wet: false }).clone()); } catch (e) { groundMat = null; }
      if (groundMat && groundMat.specular) { groundMat.specular.multiplyScalar(LOOK.spec != null ? LOOK.spec : 0.3); groundMat.shininess = Math.min(groundMat.shininess || 30, 20); }
      if (!groundMat) groundMat = own(new T.MeshStandardMaterial({ color: 0x5a5040, roughness: 0.95 }));
      if (LOOK.gk) groundMat.color.setRGB(LOOK.gk[0], LOOK.gk[1], LOOK.gk[2]);
      var geo = own(new T.PlaneGeometry(160, 160, 1, 1)); geo.rotateX(-Math.PI / 2);
      var uv = geo.attributes.uv, pos = geo.attributes.position, k = LOOK.uv || 0.5;
      for (var i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * k, pos.getZ(i) * k);
      var m = new T.Mesh(geo, groundMat); m.receiveShadow = true; m.name = 'dhb:ground'; world.add(m);
      // a soft dark vignette on the ground round the field (draws the eye in), and a lighter trodden field
      var c = document.createElement('canvas'); c.width = c.height = 256; var g = c.getContext('2d');
      var gr = g.createRadialGradient(128, 128, 40, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      var vt = own(new T.CanvasTexture(c)), vg = own(new T.PlaneGeometry(44, 30)); vg.rotateX(-Math.PI / 2);
      var vm = new T.Mesh(vg, own(new T.MeshBasicMaterial({ map: vt, transparent: true, depthWrite: false })));
      vm.position.y = 0.004; vm.renderOrder = 1; world.add(vm);
    })();

    // the hex grid: thin outlines (static) and the fills (per-hex colours, updated as the turn changes)
    var fillGeo, fillCol, gridMesh, fillMesh;
    (function () {
      var n = W * H, ring = [], rcol = [];
      var fpos = new Float32Array(n * 6 * 3 * 3), fcol = new Float32Array(n * 6 * 3 * 4);
      for (var i = 0; i < n; i++) {
        var p = hexXZ(i);
        for (var k = 0; k < 6; k++) {
          var a0 = Math.PI / 6 + k * Math.PI / 3, a1 = a0 + Math.PI / 3;
          var ro = HR * 0.985, ri = HR * 0.93, rf = HR * 0.9;
          var o0 = [p[0] + Math.cos(a0) * ro, p[1] + Math.sin(a0) * ro], o1 = [p[0] + Math.cos(a1) * ro, p[1] + Math.sin(a1) * ro];
          var i0 = [p[0] + Math.cos(a0) * ri, p[1] + Math.sin(a0) * ri], i1 = [p[0] + Math.cos(a1) * ri, p[1] + Math.sin(a1) * ri];
          ring.push(o0[0], 0, o0[1], i0[0], 0, i0[1], o1[0], 0, o1[1], o1[0], 0, o1[1], i0[0], 0, i0[1], i1[0], 0, i1[1]);
          var base = (i * 6 + k) * 9;
          fpos.set([p[0], 0, p[1], p[0] + Math.cos(a1) * rf, 0, p[1] + Math.sin(a1) * rf, p[0] + Math.cos(a0) * rf, 0, p[1] + Math.sin(a0) * rf], base);
        }
      }
      var gg = own(new T.BufferGeometry()); gg.setAttribute('position', new T.Float32BufferAttribute(ring, 3)); gg.computeVertexNormals();
      var dark = LOOK.decor === 'snow' || LOOK.decor === 'sand';
      gridMesh = new T.Mesh(gg, own(new T.MeshBasicMaterial({ color: dark ? 0x2a2418 : 0xf4e6c0, transparent: true, opacity: dark ? 0.24 : 0.24, depthWrite: false, side: T.DoubleSide })));
      gridMesh.position.y = 0.012; gridMesh.renderOrder = 2; world.add(gridMesh);
      fillGeo = own(new T.BufferGeometry()); fillGeo.setAttribute('position', new T.BufferAttribute(fpos, 3));
      fillCol = new T.BufferAttribute(fcol, 4); fillCol.setUsage(T.DynamicDrawUsage); fillGeo.setAttribute('color', fillCol);
      fillMesh = new T.Mesh(fillGeo, own(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide })));
      fillMesh.position.y = 0.014; fillMesh.renderOrder = 3; world.add(fillMesh);
    })();
    var hexFill = new Float32Array(W * H * 4);
    function setFill(i, r, g, bb, a) { hexFill[i * 4] = r; hexFill[i * 4 + 1] = g; hexFill[i * 4 + 2] = bb; hexFill[i * 4 + 3] = a; }
    function clearFills() { hexFill.fill(0); }
    function pushFills() {
      var a = fillCol.array;
      for (var i = 0; i < W * H; i++) for (var v = 0; v < 18; v++) { var o = (i * 18 + v) * 4; a[o] = hexFill[i * 4]; a[o + 1] = hexFill[i * 4 + 1]; a[o + 2] = hexFill[i * 4 + 2]; a[o + 3] = hexFill[i * 4 + 3]; }
      fillCol.needsUpdate = true;
    }

    // glow texture (soft round), shared by rings, bolts, sparkles
    var glowTex = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return own(new T.CanvasTexture(c));
    })();
    var ringTex = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 30, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.8, 'rgba(255,255,255,1)'); gr.addColorStop(0.9, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return own(new T.CanvasTexture(c));
    })();
    var planeGeo = own(new T.PlaneGeometry(1, 1)); planeGeo.rotateX(-Math.PI / 2);
    // the active stack's ring
    var activeRing = new T.Mesh(planeGeo, own(new T.MeshBasicMaterial({ map: ringTex, color: 0xffd060, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
    activeRing.position.y = 0.02; activeRing.renderOrder = 4; activeRing.visible = false; world.add(activeRing);
    // the attack arrow (where the blow comes from)
    var arrowMesh = (function () {
      var s = new T.Shape(); s.moveTo(-0.07, -0.22); s.lineTo(0.07, -0.22); s.lineTo(0.07, 0.02); s.lineTo(0.16, 0.02); s.lineTo(0, 0.24); s.lineTo(-0.16, 0.02); s.lineTo(-0.07, 0.02); s.closePath();
      var g = own(new T.ShapeGeometry(s)); g.rotateX(-Math.PI / 2);
      var m = new T.Mesh(g, own(new T.MeshBasicMaterial({ color: 0xffe080, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: T.DoubleSide })));
      m.scale.setScalar(1.35); m.position.y = 0.03; m.renderOrder = 19; m.visible = false; world.add(m); return m;
    })();

    // ---------------------------------------------------------------- backdrop and obstacles
    var R0 = rng((b.seed | 0) * 7 + 11);
    var trees = [], deadTrees = [], rocks = [], props = [];
    var sway = [];   // props with userData.anim
    function inField(x, z, m) { return Math.abs(x) < 8.2 + (m || 0) && Math.abs(z) < 5.0 + (m || 0); }
    function ringPoints(n, opt) {
      var out = [], tries = 0; opt = opt || {};
      while (out.length < n && tries++ < n * 40) {
        var x = (R0() * 2 - 1) * (opt.xr || 24), z = -16 + R0() * (opt.zr || 26);
        if (inField(x, z, opt.margin != null ? opt.margin : 1.6)) continue;
        if (Math.abs(x) < 11.2 && Math.abs(z) < 3.2) continue;          // the heroes' places
        if (z > 5.4 && !opt.front) continue;                            // keep the camera's side open
        var ok = true; for (var j = 0; j < out.length; j++) { var dx = out[j][0] - x, dz = out[j][1] - z; if (dx * dx + dz * dz < (opt.gap || 2.2) * (opt.gap || 2.2)) { ok = false; break; } }
        if (ok) out.push([x, z]);
      }
      return out;
    }
    function addTrees(list, o) { if (!list.length) return; var g = D3.scenery.trees(list, o); g.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); world.add(g); sceneryGroups.push(g); }
    function addRock(x, z, r, seed, col) { var m = D3.scenery.boulder(r, seed, { color: col }); m.position.set(x, r * 0.25, z); m.rotation.y = R0() * 6.28; world.add(m); sceneryGroups.push(m); return m; }
    function addProp(kind, x, z, seed, s, rot) {
      try { var g = D3.scenery.prop(kind, seed, { rot: rot || 0 }); g.position.set(x, 0, z); g.scale.setScalar(s || 1); g.rotation.y = rot || 0; world.add(g); sceneryGroups.push(g); if (g.userData.anim || g.userData.near) sway.push(g); return g; } catch (e) { return null; }
    }
    function grassField(count, tint, opts2) {
      if (!tint || !D3.scenery.grass) return;
      var A = new Float32Array(count * 4), Bb = new Float32Array(count * 4), n = 0;
      for (var i = 0; i < count; i++) {
        var x = (R0() * 2 - 1) * 26, z = -18 + R0() * 30;
        var inside = inField(x, z, 0.3);
        if (inside && R0() > (opts2.fieldK || 0)) continue;
        A[n * 4] = x; A[n * 4 + 1] = 0; A[n * 4 + 2] = z; A[n * 4 + 3] = R0();
        Bb[n * 4] = (inside ? 0.06 : 0.1) + R0() * (inside ? 0.06 : 0.16); Bb[n * 4 + 1] = 0.008 + R0() * 0.006; Bb[n * 4 + 2] = R0() * 6.28; Bb[n * 4 + 3] = 0.15 + R0() * 0.2; n++;
      }
      if (!n) return;
      var m = D3.scenery.grass(A.subarray(0, n * 4), Bb.subarray(0, n * 4), { tint: tint, sun: [0.4, 0.8, 0.45] });
      world.add(m); sceneryGroups.push(m);
    }
    function buildDecor() {
      var d = LOOK.decor, s = (b.seed | 0) + 1;
      var treeOpt = {};
      if (d === 'meadow' || d === 'forest') {
        var pts = ringPoints(d === 'forest' ? 70 : 38, { gap: d === 'forest' ? 1.7 : 2.4 });
        addTrees(pts.map(function (p, i) { return { kind: (d === 'forest' ? R0() < 0.55 : R0() < 0.25) ? 'pine' : 'oak', x: p[0], y: 0, z: p[1], scale: 0.8 + R0() * 0.6, seed: s + i * 7 }; }), { tint: LOOK.tint });
        ringPoints(10, { gap: 3, front: true, margin: 1.2 }).forEach(function (p, i) { addRock(p[0], p[1], 0.25 + R0() * 0.45, s + 90 + i, '#8a877e'); });
        grassField(phone ? 18000 : 46000, LOOK.grass, { fieldK: 0.05 });
      } else if (d === 'dead') {
        var dp = ringPoints(26, { gap: 2.6 });
        addTrees(dp.map(function (p, i) { return { kind: R0() < 0.3 ? 'pine' : 'oak', x: p[0], y: 0, z: p[1], scale: 0.7 + R0() * 0.6, seed: s + i * 5, leaves: false }; }), { bark: [0.42, 0.4, 0.42] });
        var bk = D3.scenery.bones(), bp = ringPoints(26, { gap: 1.4, front: true, margin: 0.8 });
        bp.forEach(function (p, i) { if (i % 3 === 0) bk.heap(p[0], p[1], R0() * 6.28, s + i); else if (i % 3 === 1) bk.skull(p[0], 0, p[1], R0() * 6.28, s + i); else bk.bone(p[0], 0.02, p[1], R0() * 6.28, 0.3 + R0() * 0.2); });
        var bg = bk.build(); world.add(bg); sceneryGroups.push(bg);
        ringPoints(10, { gap: 3 }).forEach(function (p, i) { addRock(p[0], p[1], 0.3 + R0() * 0.6, s + 40 + i, '#6c6a70'); });
        try {
          var gv = D3.scenery.graves({ cols: 9, rows: 4, tombs: [[2, 1], [6, 2]], graves: [[1, 2], [3, 2], [4, 1], [5, 2], [7, 1], [4, 2]], face: 0 });
          gv.position.set(-4.5, 0, -10.5); world.add(gv); sceneryGroups.push(gv);
        } catch (e) { /* no graves */ }
      } else if (d === 'lava') {
        ringPoints(34, { gap: 2.0, front: true, margin: 1.0 }).forEach(function (p, i) { addRock(p[0], p[1], 0.35 + R0() * (p[1] < -6 ? 1.6 : 0.6), s + i, LOOK.rock); });
        ringPoints(6, { gap: 6 }).forEach(function (p, i) { var g = addProp('brazier', p[0], p[1], s + 300 + i, 1.4); });
        lavaPools();
      } else if (d === 'rough') {
        ringPoints(30, { gap: 2.0, front: true, margin: 1.0 }).forEach(function (p, i) { addRock(p[0], p[1], 0.3 + R0() * (p[1] < -6 ? 1.5 : 0.55), s + i, LOOK.rock); });
        addTrees(ringPoints(12, { gap: 3 }).map(function (p, i) { return { kind: 'pine', x: p[0], y: 0, z: p[1], scale: 0.7 + R0() * 0.5, seed: s + i * 3 }; }), { tint: [0.8, 0.85, 0.7] });
        grassField(phone ? 6000 : 14000, [0.85, 0.82, 0.6], { fieldK: 0.03 });
      } else if (d === 'sand') {
        ringPoints(22, { gap: 2.6, front: true, margin: 1.0 }).forEach(function (p, i) { addRock(p[0], p[1], 0.3 + R0() * (p[1] < -6 ? 1.6 : 0.5), s + i, LOOK.rock); });
        var sb = D3.scenery.bones(); ringPoints(8, { gap: 3, front: true }).forEach(function (p, i) { sb.skull(p[0], 0, p[1], R0() * 6.28, s + i); sb.bone(p[0] + 0.3, 0.02, p[1] + 0.1, R0() * 6.28, 0.35); });
        var sbg = sb.build(); world.add(sbg); sceneryGroups.push(sbg);
        ringPoints(4, { gap: 7 }).forEach(function (p, i) { addProp('column', p[0], p[1], s + 500 + i, 1.1); });
      } else if (d === 'cave') {
        ringPoints(36, { gap: 2.0, front: true, margin: 1.0 }).forEach(function (p, i) { addRock(p[0], p[1], 0.35 + R0() * (p[1] < -6 ? 1.8 : 0.6), s + i, LOOK.rock); });
        crystals();
        ringPoints(5, { gap: 6 }).forEach(function (p, i) { addProp('brazier', p[0], p[1], s + 300 + i, 1.4); });
      } else if (d === 'snow') {
        ringPoints(20, { gap: 2.4, front: true, margin: 1.0 }).forEach(function (p, i) { addRock(p[0], p[1], 0.3 + R0() * (p[1] < -6 ? 1.4 : 0.5), s + i, LOOK.rock); });
        addTrees(ringPoints(26, { gap: 2.2 }).map(function (p, i) { return { kind: 'pine', x: p[0], y: 0, z: p[1], scale: 0.8 + R0() * 0.6, seed: s + i * 3 }; }), { tint: [0.78, 0.9, 0.92], leafK: 0.85 });
      } else if (d === 'swamp') {
        addTrees(ringPoints(30, { gap: 2.2 }).map(function (p, i) { return { kind: 'oak', x: p[0], y: 0, z: p[1], scale: 0.7 + R0() * 0.6, seed: s + i * 3, leaves: R0() < 0.5 }; }), { tint: [0.7, 0.8, 0.55], bark: [0.4, 0.38, 0.32], leafK: 0.6 });
        swampPools();
        grassField(phone ? 14000 : 36000, LOOK.grass, { fieldK: 0.12 });
      }
    }
    function lavaPools() {
      var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,220,120,1)'); gr.addColorStop(0.35, 'rgba(255,110,20,0.95)'); gr.addColorStop(0.7, 'rgba(140,30,6,0.6)'); gr.addColorStop(1, 'rgba(40,8,2,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      var tex = own(new T.CanvasTexture(c)); tex.colorSpace = T.SRGBColorSpace;
      var mat = own(new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: true }));
      ringPoints(14, { gap: 3.2, margin: 0.5 }).forEach(function (p) { var m = new T.Mesh(planeGeo, mat); var s = 1.5 + R0() * 2.5; m.scale.set(s, 1, s * (0.6 + R0() * 0.5)); m.rotation.y = R0() * 6; m.position.set(p[0], 0.02, p[1]); m.renderOrder = 1; world.add(m); });
      embers = true;
    }
    function swampPools() {
      var wm; try { wm = D3.scenery.material('swamp', 'floor2', { tag: 'dhbw' }); } catch (e) { wm = null; }
      if (!wm) return;
      wm = own(wm.clone()); wm.color.setRGB(0.22, 0.27, 0.18); if (wm.emissive) wm.emissive.multiplyScalar(0.15); if (wm.specular) wm.specular.multiplyScalar(0.6);
      var geo = own(new T.CircleGeometry(1, 28)); geo.rotateX(-Math.PI / 2);
      ringPoints(8, { gap: 4.5, margin: 0.8 }).forEach(function (p) { var m = new T.Mesh(geo, wm); var s = 1.2 + R0() * 2.2; m.scale.set(s, 1, s * (0.5 + R0() * 0.4)); m.position.set(p[0], 0.01, p[1]); m.receiveShadow = true; world.add(m); });
    }
    var crystalMat = null;
    function crystals() {
      crystalMat = own(new T.MeshStandardMaterial({ color: 0x9a7aff, emissive: 0x5a2ad0, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }));
      var geo = own(D3.scenery.crystal());
      ringPoints(16, { gap: 2.6, front: true, margin: 0.8 }).forEach(function (p, i) {
        var n = 2 + (R0() * 4 | 0); for (var k = 0; k < n; k++) { var m = new T.Mesh(geo, crystalMat); var s = 1.5 + R0() * 3.5; m.scale.setScalar(s); m.position.set(p[0] + (R0() - 0.5) * 0.6, 0, p[1] + (R0() - 0.5) * 0.6); m.rotation.set((R0() - 0.5) * 0.7, R0() * 6, (R0() - 0.5) * 0.7); m.castShadow = true; world.add(m); }
      });
    }
    var embers = false;
    function buildObstacles() {
      var s = (b.seed | 0) + 77, list = [], dead = [];
      b.obstacles.forEach(function (hx, i) {
        var p = hexXZ(hx), kind = LOOK.ob;
        if (kind === 'tree') list.push({ kind: (LOOK.decor === 'forest' && i % 2) ? 'pine' : 'oak', x: p[0], y: 0, z: p[1], scale: 0.27 + R0() * 0.05, seed: s + i * 13 });
        else if (kind === 'deadtree') { dead.push({ kind: 'oak', x: p[0], y: 0, z: p[1], scale: 0.34 + R0() * 0.08, seed: s + i * 13, leaves: false }); addRock(p[0] + 0.22, p[1] + 0.12, 0.16, s + i, '#6a6660'); }
        else {
          addRock(p[0], p[1], 0.36 + R0() * 0.08, s + i * 3, LOOK.rock);
          addRock(p[0] + (R0() - 0.5) * 0.4, p[1] + (R0() - 0.5) * 0.3, 0.16 + R0() * 0.08, s + i * 3 + 1, LOOK.rock);
          if (LOOK.decor === 'cave' && crystalMat) { var cm = new T.Mesh(own(D3.scenery.crystal()), crystalMat); cm.scale.setScalar(2.2); cm.position.set(p[0] - 0.2, 0.1, p[1] + 0.1); world.add(cm); }
        }
      });
      if (list.length) addTrees(list, { tint: LOOK.tint });
      if (dead.length) addTrees(dead, { bark: [0.42, 0.4, 0.38] });
    }

    // ---------------------------------------------------------------- particles (glow points for magic, embers)
    var GLOW_MAX = 900, gPos = new Float32Array(GLOW_MAX * 3), gCol = new Float32Array(GLOW_MAX * 3), gSize = new Float32Array(GLOW_MAX);
    var glowGeo = own(new T.BufferGeometry());
    glowGeo.setAttribute('position', new T.BufferAttribute(gPos, 3)); glowGeo.setAttribute('color', new T.BufferAttribute(gCol, 3)); glowGeo.setAttribute('size', new T.BufferAttribute(gSize, 1));
    var glowMat = own(new T.ShaderMaterial({
      uniforms: { map: { value: glowTex }, scale: { value: 400 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.a, t.a); }',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending
    }));
    var glowPts = new T.Points(glowGeo, glowMat); glowPts.frustumCulled = false; glowPts.renderOrder = 8; scene.add(glowPts);
    var glows = [];
    var tmpC = new T.Color();
    function glow(x, y, z, col, o) {
      o = o || {}; if (glows.length >= GLOW_MAX) glows.shift();
      tmpC.set(col);
      glows.push({ x: x, y: y, z: z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, life: o.life || 0.6, age: 0, s0: o.size || 0.25, s1: o.size1 != null ? o.size1 : (o.size || 0.25) * 0.3, r: tmpC.r, gg: tmpC.g, b: tmpC.b, drag: o.drag || 0 });
    }
    function glowBurst(x, y, z, col, n, spd, o) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.283, e = (Math.random() - 0.3) * 1.6, v = spd * (0.4 + Math.random() * 0.8);
        glow(x, y, z, col, Object.assign({ vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + spd * 0.3, vz: Math.sin(a) * Math.cos(e) * v, g: 2.5, life: 0.4 + Math.random() * 0.5, size: 0.16 + Math.random() * 0.14, drag: 1.5 }, o || {}));
      }
    }
    function updateGlows(dt) {
      var n = 0, keep = [];
      for (var i = 0; i < glows.length; i++) {
        var p = glows[i]; p.age += dt; if (p.age >= p.life) continue;
        var dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.02) { p.y = 0.02; p.vy = 0; }
        var k = p.age / p.life, a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
        gPos[n * 3] = p.x; gPos[n * 3 + 1] = p.y; gPos[n * 3 + 2] = p.z;
        gCol[n * 3] = p.r * a; gCol[n * 3 + 1] = p.gg * a; gCol[n * 3 + 2] = p.b * a; gSize[n] = lerp(p.s0, p.s1, k); n++; keep.push(p);
      }
      glows = keep; glowGeo.setDrawRange(0, n);
      glowGeo.attributes.position.needsUpdate = true; glowGeo.attributes.color.needsUpdate = true; glowGeo.attributes.size.needsUpdate = true;
    }
    var bursts = D3.bursts(scene);
    function flash(x, y, z, col, k, dur) {
      var f = fxLights[0].until < animT ? fxLights[0] : fxLights[1];
      f.l.color.set(col); f.l.position.set(x, y, z); f.k0 = k; f.t0 = animT; f.until = animT + (dur || 0.4); f.l.intensity = k;
    }

    // ---------------------------------------------------------------- the clock: animations, tweens, waits
    var inFlight = 0, animT = 0, lastFrame = performance.now(), waits = [], tweens = [], busyTill = 0, frameNo = 0;
    function wait(sec) {
      if (skipping || closed || sec <= 0) return Promise.resolve();
      return new Promise(function (res) { waits.push({ t: animT + sec, res: res }); });
    }
    function tween(dur, fn) {
      if (skipping || closed || dur <= 0) { fn(1); return Promise.resolve(); }
      return new Promise(function (res) { var tw = { t0: animT, dur: dur, fn: fn, res: res }; tweens.push(tw); fn(0); });
    }
    function flushAll() {
      var tw = tweens; tweens = []; tw.forEach(function (x) { try { x.fn(1); } catch (e) { /* ignore */ } x.res(); });
      var w = waits; waits = []; w.forEach(function (x) { x.res(); });
      busyTill = animT;
      figList().forEach(function (f) { f.yaw = f.yawT; if (f.h && f.h.object3D) f.h.object3D.rotation.y = f.yaw; });
    }
    function busy(sec) { busyTill = Math.max(busyTill, animT + sec); }
    function settle() { return busyTill > animT ? wait(busyTill - animT) : Promise.resolve(); }
    function advance(dt) {
      animT += dt;
      if (tweens.length) {
        var keep = [];
        for (var i = 0; i < tweens.length; i++) { var tw = tweens[i], k = (animT - tw.t0) / tw.dur; if (k >= 1) { tw.fn(1); tw.res(); } else { tw.fn(k); keep.push(tw); } }
        tweens = keep.concat(tweens.slice(tweens.length));
      }
      if (waits.length) { var w2 = []; for (var j = 0; j < waits.length; j++) { if (waits[j].t <= animT) waits[j].res(); else w2.push(waits[j]); } waits = w2; }
    }

    // ---------------------------------------------------------------- figures
    var figs = {};          // stack id -> fig
    var corpses = [];
    var heroFig = [null, null];
    function figList() { var a = []; for (var k in figs) a.push(figs[k]); return a.concat(corpses); }
    function unitOf(id) { var s = B.stack(b, id); return s ? D.UNITS[s.unit] : null; }
    function nameOf(id) { var u = unitOf(id); return u ? u.name : '?'; }
    function sideDir(side) { return side ? -1 : 1; }
    function scaleFor(f) {
      var h = f.h, u = f.unit;
      if (!h.height) return 1;
      var bx = h.box, ext = bx ? Math.max(bx.max.x - bx.min.x, bx.max.z - bx.min.z) : h.radius * 2;
      var tier = u.tier || 4;
      var s = 1.3 * (0.94 + 0.025 * tier);
      if (h.height * s < 0.58) s = 0.58 / h.height;                       // tiny ones (wolf, hawk, jackal) read at a glance
      var lim = 1.2 + 0.1 * tier;                                     // the big ones: about 2 hexes at tier 7
      if (ext * s > lim) s = lim / ext;
      var maxH = 0.95 + 0.17 * tier;
      if (h.height * s > maxH) s = maxH / h.height;
      return s;
    }
    function makeFig(st, handleOpts) {
      var u = D.UNITS[st.unit], h = D3.creature(u.model, handleOpts || {});
      if (!h) return null;
      var p = hexXZ(st.hex);
      var f = { id: st.id, side: st.side, unit: u, key: st.unit, h: h, hex: st.hex, x: p[0], z: p[1], y: 0, yaw: Math.PI / 2 * sideDir(st.side), yawT: 0,
        count: st.count, hp: st.hp, alive: true, scale: 1, plate: null, ready: false, height: 0.8 };
      f.yawT = f.yaw;
      h.object3D.position.set(f.x, 0, f.z); h.object3D.rotation.y = f.yaw;
      world.add(h.object3D);
      h.ready.then(function () {
        if (closed) return;
        f.ready = true; f.scale = scaleFor(f); h.object3D.scale.setScalar(f.scale); f.height = (h.height || 0.8) * f.scale;
        h.object3D.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      });
      f.plate = makePlate(f); drawPlate(f);
      figs[st.id] = f;
      return f;
    }
    // the count plate: a canvas sprite that keeps its pixel size at any zoom
    var PW = 168, PH = 64;
    function makePlate(f) {
      var c = document.createElement('canvas'); c.width = PW; c.height = PH;
      var tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
      var mat = new T.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true });
      var sp = new T.Sprite(mat); sp.center.set(0.5, 1); sp.renderOrder = 20; scene.add(sp);
      return { c: c, g: c.getContext('2d'), tex: tex, mat: mat, sp: sp, key: '' };
    }
    function drawPlate(f) {
      var P = f.plate; if (!P) return;
      var u = f.unit, hpK = clamp(f.hp / u.hp, 0, 1), act = activeId === f.id;
      var key = f.count + '|' + f.hp + '|' + act;
      if (key === P.key) return; P.key = key;
      var g = P.g; g.clearRect(0, 0, PW, PH);
      var col = sideCol[f.side];
      var rr = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      var bw = 108, bx = (PW - bw) / 2;
      if (act) { g.shadowColor = '#ffd060'; g.shadowBlur = 12; }
      rr(bx, 4, bw, 44, 9); g.fillStyle = 'rgba(14,10,7,0.88)'; g.fill(); g.shadowBlur = 0;
      g.lineWidth = act ? 5 : 4; g.strokeStyle = act ? '#ffd060' : col; g.stroke();
      g.fillStyle = col; rr(bx + 4, 8, 12, 36, 4); g.fill();
      g.font = 'bold 32px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(String(f.count), PW / 2 + 6, 27);
      // hp bar of the top creature
      rr(bx + 6, 52, bw - 12, 9, 4); g.fillStyle = 'rgba(14,10,7,0.88)'; g.fill();
      if (hpK > 0) { rr(bx + 8, 54, (bw - 16) * hpK, 5, 2.5); g.fillStyle = hpK > 0.5 ? '#6ad04a' : hpK > 0.25 ? '#e0b030' : '#e04a30'; g.fill(); }
      P.tex.needsUpdate = true;
    }
    function dropPlate(f) { if (!f.plate) return; scene.remove(f.plate.sp); f.plate.tex.dispose(); f.plate.mat.dispose(); f.plate = null; }
    function placeFig(f) { var o = f.h.object3D; o.position.set(f.x, f.y, f.z); }
    function faceTo(f, x, z, snap) { var dx = x - f.x, dz = z - f.z; if (dx * dx + dz * dz < 1e-6) return; f.yawT = Math.atan2(dx, dz); if (snap || skipping) { f.yaw = f.yawT; f.h.object3D.rotation.y = f.yaw; } }
    function faceFig(f, t, snap) { faceTo(f, t.x, t.z, snap); }
    function nearestEnemy(f) {
      var best = null, bd = 1e9;
      for (var k in figs) { var o = figs[k]; if (!o.alive || o.side === f.side) continue; var d = (o.x - f.x) * (o.x - f.x) + (o.z - f.z) * (o.z - f.z); if (d < bd) { bd = d; best = o; } }
      return best;
    }
    function faceEnemies() { for (var k in figs) { var f = figs[k]; if (!f.alive) continue; var e = nearestEnemy(f); if (e) faceFig(f, e); } }

    function makeHero(side) {
      var hs = (opts.heroes && opts.heroes[side ? 'defender' : 'attacker']) || null, bh = b.sides[side].hero;
      if (!hs && !bh) return null;
      var look = (hs && hs.look) || (hs && hs.cls) || (bh && bh.cls) || 'Hero';
      var h = D3.hero(look);
      if (!h) return null;
      var x = side ? 9.35 : -9.35, z = -0.6;
      h.object3D.position.set(x, 0, z); h.object3D.rotation.y = side ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35; h.object3D.scale.setScalar(1.45);
      world.add(h.object3D);
      h.ready.then(function () { if (!closed) h.object3D.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); });
      // the hero's standard: a pole and a cloth in the side's colour
      var pole = new T.Mesh(own(new T.CylinderGeometry(0.025, 0.03, 2.4, 8)), own(new T.MeshStandardMaterial({ color: 0x3a2a18, roughness: 0.8 })));
      pole.position.set(x + (side ? 0.55 : -0.55), 1.2, z - 0.35); pole.castShadow = true; world.add(pole);
      var cloth = new T.Mesh(own(new T.PlaneGeometry(0.55, 0.85, 6, 6)), own(new T.MeshStandardMaterial({ color: new T.Color(sideCol[side]), roughness: 0.85, side: T.DoubleSide })));
      cloth.position.set(x + (side ? 0.55 : -0.55) + (side ? -0.28 : 0.28), 1.95, z - 0.35); cloth.castShadow = true; world.add(cloth);
      var cp = cloth.geometry.attributes.position, c0 = Float32Array.from(cp.array);
      return { h: h, side: side, x: x, z: z, cloth: cloth, c0: c0, name: (hs && hs.name) || (bh && bh.name) || 'Hero' };
    }

    // ---------------------------------------------------------------- floating text
    var floats = [];
    function floatText(x, y, z, text, col, o) {
      o = o || {}; if (skipping && !o.keep) return;
      var el = document.createElement('div'); el.className = 'dhb-ft' + (o.small ? ' small' : ''); el.textContent = text; el.style.color = col || '#fff';
      fxEl.appendChild(el);
      floats.push({ el: el, x: x, y: y, z: z, t0: animT, life: o.life || 1.3, rise: o.rise || 0.7, dx: o.dx || 0 });
    }
    function floatOn(f, text, col, o) { if (!f) return; floatText(f.x, f.y + Math.max(0.5, f.height) + 0.15, f.z, text, col, o); }
    var vtmp = new T.Vector3();
    function toScreen(x, y, z) {
      vtmp.set(x, y, z).project(cam);
      return { x: (vtmp.x * 0.5 + 0.5) * vw, y: (-vtmp.y * 0.5 + 0.5) * vh, behind: vtmp.z > 1 };
    }
    function updateFloats() {
      var keep = [];
      for (var i = 0; i < floats.length; i++) {
        var f = floats[i], k = (animT - f.t0) / f.life;
        if (k >= 1 || closed) { f.el.remove(); continue; }
        var s = toScreen(f.x, f.y + f.rise * ease(Math.min(1, k * 1.3)), f.z);
        f.el.style.left = (s.x + f.dx) + 'px'; f.el.style.top = s.y + 'px'; f.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
        keep.push(f);
      }
      floats = keep;
    }
    function banner(text, dur) {
      bannerEl.textContent = text; bannerEl.style.opacity = 1;
      clearTimeout(banner.t); banner.t = setTimeout(function () { bannerEl.style.opacity = 0; }, (dur || 1.1) * 1000 / Math.max(1, speed * 0.7));
    }

    // ---------------------------------------------------------------- log
    var logLines = [];
    function log(text) {
      logLines.push(text); if (logLines.length > 80) logLines.shift();
      renderLog();
      if (opts.onLog) { try { opts.onLog(text); } catch (e) { /* ignore */ } }
    }
    function renderLog() {
      var open2 = logEl.classList.contains('open'), lines = open2 ? logLines.slice(-40) : logLines.slice(-2);
      logEl.innerHTML = lines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('');
      if (open2) logEl.scrollTop = 1e6;
    }
    logEl.addEventListener('click', function () { logEl.classList.toggle('open'); renderLog(); });

    // ---------------------------------------------------------------- HUD: heroes and the turn order
    var portraits = {};   // model -> dataURL
    function portraitOf(model) {
      if (portraits[model] !== undefined) return portraits[model];
      portraits[model] = null;
      D3.portrait(model, 96, { small: true }).then(function (c) {
        if (closed || !c) return;
        try { portraits[model] = c.toDataURL(); } catch (e) { portraits[model] = null; }
        drawOrder();
      });
      return null;
    }
    function drawHeroes() {
      [0, 1].forEach(function (side) {
        var h = b.sides[side].hero, el = heroEls[side];
        if (!h) { el.innerHTML = '<b style="color:' + sideCol[side] + '">' + esc(sideName[side]) + '</b>'; return; }
        var maxM = Math.max(1, (h.kno || 0) * 10, h.mana), mk = clamp(h.mana / maxM, 0, 1);
        el.innerHTML = '<b style="color:' + sideCol[side] + '">' + esc(h.name || sideName[side]) + '</b>' +
          '<div class="st">Atk ' + h.atk + ' &middot; Def ' + h.def + ' &middot; Pow ' + h.pow + ' &middot; Kno ' + h.kno + '</div>' +
          '<div class="st">Mana ' + h.mana + (b.sides[side].cast ? ' &middot; cast this round' : '') + '</div><div class="mana"><i style="width:' + Math.round(mk * 100) + '%"></i></div>';
      });
    }
    function upcoming(n) {
      var out = [], seen = {};
      var push = function (id, rnd) { var s = B.stack(b, id); if (!s || !s.alive) return; out.push({ id: id, s: s, next: rnd }); };
      if (b.active != null) { push(b.active, false); seen[b.active] = 1; }
      b.queue.forEach(function (id) { var s = B.stack(b, id); if (s && s.alive && !s.acted && !seen[id]) { push(id, false); seen[id] = 1; } });
      b.waitQ.forEach(function (id) { var s = B.stack(b, id); if (s && s.alive && !s.acted && !seen[id]) { push(id, false); seen[id] = 1; } });
      var alive = b.stacks.filter(function (s) { return s.alive; }).sort(function (p, q) { return B.speed(b, q) - B.speed(b, p) || p.side - q.side || p.id - q.id; });
      var guard = 0;
      while (out.length < n && alive.length && guard++ < 6) { out.push({ round: true }); alive.forEach(function (s) { if (out.length < n + 1) out.push({ id: s.id, s: s, next: true }); }); }
      return out.slice(0, n + 1);
    }
    function drawOrder() {
      if (closed) return;
      var n = phone ? 6 : 11, list = upcoming(n), html = '';
      list.forEach(function (e, i) {
        if (e.round) { html += '<div class="dhb-oi rnd">R' + (b.round + 1) + '</div>'; return; }
        var u = D.UNITS[e.s.unit], pic = portraitOf(u.model);
        html += '<div class="dhb-oi' + (i === 0 && b.active === e.id ? ' cur' : '') + '" title="' + esc(u.name) + '" style="border-color:' + sideCol[e.s.side] + ';' + (pic ? 'background-image:url(' + pic + ')' : '') + '"><span>' + e.s.count + '</span></div>';
      });
      orderEl.innerHTML = html;
    }

    // ---------------------------------------------------------------- camera
    var camYaw = 0, camPitch = 0.74, zoom = 1, target = new T.Vector3(0, 0, 0.35), baseDist = 20, vw = 1, vh = 1;
    var yaw0 = 0;
    function camPlace(c, yaw, pitch, dist, tgt) {
      c.position.set(tgt.x + Math.sin(yaw) * Math.cos(pitch) * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      c.lookAt(tgt); c.updateMatrixWorld(true);
    }
    var fitCam = new T.PerspectiveCamera(FOV, 1, 0.3, 300);
    function fitDist(yaw, pitch) {
      fitCam.aspect = vw / vh; fitCam.fov = FOV; fitCam.updateProjectionMatrix();
      var pts = [], tgt = new T.Vector3(0, 0, 0.35);
      [-8.0, 8.0].forEach(function (x) { [-4.9, 4.9].forEach(function (z) { pts.push(new T.Vector3(x, 0, z)); pts.push(new T.Vector3(x, 1.1, z)); }); });
      [-9.9, 9.9].forEach(function (x) { pts.push(new T.Vector3(x, 0, -0.2)); pts.push(new T.Vector3(x, 1.4, -0.2)); });
      var topM = (phone ? 70 : 84) / vh * 2, botM = (phone ? 62 : 70) / vh * 2;
      var lo = 4, hi = 120;
      for (var it = 0; it < 30; it++) {
        var mid = (lo + hi) / 2, ok = true; camPlace(fitCam, yaw, pitch, mid, tgt);
        for (var i = 0; i < pts.length; i++) { var p = pts[i].clone().project(fitCam); if (Math.abs(p.x) > 0.97 || p.y > 1 - topM || p.y < -1 + botM || p.z > 1) { ok = false; break; } }
        if (ok) hi = mid; else lo = mid;
      }
      return hi;
    }
    function resize() {
      var r = rootEl.getBoundingClientRect(); vw = Math.max(1, r.width); vh = Math.max(1, r.height);
      phone = Math.min(vw, vh) < 560;
      R.setSize(vw, vh, false);
      cam.aspect = vw / vh; cam.updateProjectionMatrix();
      // a tall screen: look from behind the player's side so the field runs up the screen
      var tall = vw / vh < 0.85, ps = human[1] && !human[0] ? 1 : 0;
      var ny = tall ? (ps ? Math.PI / 2 : -Math.PI / 2) : 0;
      if (ny !== yaw0) { camYaw += ny - yaw0; yaw0 = ny; }
      baseDist = fitDist(camYaw, camPitch);
    }
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { resize(); }) : null;
    if (ro) ro.observe(rootEl); else addEventListener('resize', resize);
    var shake = 0;
    function updateCamera() {
      var d = baseDist * zoom;
      var tg = target;
      if (shake > 0) { tg = target.clone().add(new T.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.5, (Math.random() - 0.5) * shake)); }
      camPlace(cam, camYaw, camPitch, d, tg);
      scene.fog.near = d * 0.95; scene.fog.far = d * 3.2 + 20;
      glowMat.uniforms.scale.value = vh * R.getPixelRatio() / (2 * Math.tan(FOV * Math.PI / 360));
    }
    function setView(yaw, pitch, z) {
      camYaw = clamp(yaw, yaw0 - 0.75, yaw0 + 0.75); camPitch = clamp(pitch, 0.55, 1.32); zoom = clamp(z, 0.42, 1.35);
      baseDist = fitDist(camYaw, camPitch);
    }

    // ---------------------------------------------------------------- the frame loop
    var raf = 0, wd = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      tick();
    }
    function tick() {
      if (closed) return;
      var now = performance.now(), rdt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
      var dt = rdt * speed;
      frameNo++;
      advance(dt);
      if (shake > 0) shake = Math.max(0, shake - rdt * 1.5);
      // figures
      var turnK = 1 - Math.exp(-rdt * 12 * Math.max(1, speed * 0.7));
      figList().forEach(function (f) {
        if (!f.h) return;
        if (f.yaw !== f.yawT) { f.yaw = angLerp(f.yaw, f.yawT, turnK); if (Math.abs(f.yaw - f.yawT) < 0.002) f.yaw = f.yawT; f.h.object3D.rotation.y = f.yaw; }
        f.h.update(dt);
      });
      heroFig.forEach(function (hf) {
        if (!hf) return; hf.h.update(dt);
        var cp = hf.cloth.geometry.attributes.position, t = animT * 2.2;
        for (var i = 0; i < cp.count; i++) { var x0 = hf.c0[i * 3], y0 = hf.c0[i * 3 + 1], k = (x0 + 0.275) / 0.55; var kk = hf.side ? 1 - k : k; cp.setZ(i, Math.sin(t + kk * 4 + y0 * 2) * 0.06 * kk); }
        cp.needsUpdate = true; hf.cloth.geometry.computeVertexNormals();
      });
      // active ring
      var af = activeId != null ? figs[activeId] : null;
      if (af && af.alive && phase !== 'end') {
        activeRing.visible = true; var rs = clamp(af.h.radius * af.scale * 2.6 + 0.35, 0.95, 2.4);
        activeRing.position.set(af.x, 0.02 + (af.flyY || 0) * 0, af.z); activeRing.scale.set(rs, 1, rs);
        activeRing.material.opacity = 0.65 + Math.sin(now / 180) * 0.3;
      } else activeRing.visible = false;
      // fx lights
      fxLights.forEach(function (f) { if (f.until > animT) { var k = (animT - f.t0) / (f.until - f.t0); f.l.intensity = f.k0 * (1 - k); } else if (f.l.intensity) { f.l.intensity = 0; } });
      if (embers && frameNo % 3 === 0) { var ex = (Math.random() * 2 - 1) * 14, ez = (Math.random() * 2 - 1) * 9; glow(ex, 0.1, ez, '#ff7a28', { vy: 0.4 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.2, life: 2.5, size: 0.08, size1: 0.02 }); }
      if (crystalMat) crystalMat.emissiveIntensity = 0.8 + Math.sin(now / 900) * 0.25;
      updateGlows(dt); bursts.update(dt);
      D3.scenery.tick(now / 1000);
      for (var i = 0; i < sway.length; i++) { var ud = sway[i].userData; if (ud.anim) ud.anim(now / 1000, i); if (ud.near) ud.near(now / 1000, i, 9, rdt); }
      updateCamera();
      // plates follow their figures, keep their pixel size
      var cdx = cam.position.x - target.x, cdz = cam.position.z - target.z, cl = Math.hypot(cdx, cdz) || 1, rx = cdz / cl, rz = -cdx / cl;
      var s0 = toScreen(target.x, 0, target.z), s1 = toScreen(target.x + rx, 0, target.z + rz), hexPx = Math.hypot(s1.x - s0.x, s1.y - s0.y);
      var ph = clamp(hexPx * 0.4, 15, 28), sy = ph / vh * 2 * Math.tan(FOV * Math.PI / 360);
      for (var k in figs) {
        var f = figs[k]; if (!f.plate) continue;
        var off = clamp(f.h.radius * f.scale * 0.45, 0.2, 0.6);
        f.plate.sp.position.set(f.x + cdx / cl * off + rx * 0.26, f.y + 0.02, f.z + cdz / cl * off + rz * 0.26);
        f.plate.sp.scale.set(sy * PW / PH, sy, 1);
        f.plate.sp.visible = f.alive;
      }
      updateFloats();
      R.render(scene, cam);
    }
    // a watchdog: if the page stops drawing frames (a hidden tab), keep the clock going so the battle never hangs
    wd = setInterval(function () { if (!closed && performance.now() - lastFrame > 250) { lastFrame = performance.now() - 100; tick(); } }, 120);

    // ---------------------------------------------------------------- event playback
    var activeId = null;
    function figOf(id) { return figs[id] || null; }
    function chest(f) { return new T.Vector3(f.x, f.y + Math.max(0.3, f.height * 0.55), f.z); }
    async function playEvents(evs) {
      for (var i = 0; i < evs.length; i++) {
        if (closed) return;
        try { await playOne(evs[i], evs, i); } catch (e) { console.error('battle3d: event ' + evs[i].type + ': ' + (e && e.stack || e)); }
      }
      await settle();
      faceEnemies();
      drawHeroes();
    }
    async function playOne(e, evs, i) {
      var f = e.unit != null ? figOf(e.unit) : null;
      switch (e.type) {
        case 'round':
          log('Round ' + e.round);
          if (e.round > 1) banner('Round ' + e.round, 0.9);
          drawHeroes();
          break;
        case 'turn':
          await settle();
          activeId = e.unit;
          for (var k in figs) drawPlate(figs[k]);
          drawOrder();
          if (e.extra) { floatOn(f, 'Again!', '#ffd060'); }
          await wait(0.08);
          break;
        case 'move': await playMove(e, f); break;
        case 'attack': case 'retaliate': await playStrike(e, f); break;
        case 'shoot': await playShot(e, f); break;
        case 'damage': await playDamage(e, f); break;
        case 'death': await playDeath(e, f); break;
        case 'heal':
          if (f) { f.count = e.count; f.hp = e.hp; drawPlate(f); }
          if (e.source !== 'regen' || e.amount > 0) {
            floatOn(f, '+' + e.amount + (e.revived ? ' (' + e.revived + ' rise)' : ''), '#8cff8a', { small: e.source === 'lifeDrain' });
            if (f) { var c = chest(f); glowBurst(c.x, c.y, c.z, '#7dff9a', 10, 0.9, { g: -0.8 }); }
          }
          log(nameOf(e.unit) + (e.source === 'regen' ? ' regenerate ' : e.source === 'lifeDrain' ? ' drain ' : ' are healed for ') + e.amount + (e.revived ? ', ' + e.revived + ' rise again' : ''));
          await wait(0.15);
          break;
        case 'morale':
          floatOn(f, e.good ? 'High morale!' : 'Falters!', e.good ? '#ffd060' : '#ff7a6a');
          if (f && e.good) { var c2 = chest(f); glowBurst(c2.x, c2.y, c2.z, '#ffd060', 14, 1.2, { g: -0.5 }); }
          log(nameOf(e.unit) + (e.good ? ' are inspired and act again' : ' falter and lose their turn'));
          await wait(0.45);
          break;
        case 'wait': floatOn(f, 'Wait', '#d8c8a0', { small: true }); log(nameOf(e.unit) + ' wait'); await wait(0.2); break;
        case 'defend':
          floatOn(f, 'Defend', '#a8c8ff', { small: true }); log(nameOf(e.unit) + ' defend');
          if (f) ringFx(f.x, f.z, '#a8c8ff', 1.0, 0.7, 0.6);
          await wait(0.25); break;
        case 'spell': await playSpell(e); break;
        case 'buff': {
          var sp = root.DH.data.SPELLS[e.spell], statName = { spd: 'Speed', def: 'Defense', atk: 'Attack' }[e.stat] || e.stat;
          floatOn(f, (e.amount > 0 ? '+' : '') + e.amount + ' ' + statName, e.amount > 0 ? '#9ad8ff' : '#c89aff');
          log(nameOf(e.unit) + ': ' + (sp ? sp.name : e.spell) + ' (' + (e.amount > 0 ? '+' : '') + e.amount + ' ' + statName.toLowerCase() + ', ' + e.rounds + ' rounds)');
          await wait(0.25); break;
        }
        case 'summon': {
          var st = B.stack(b, e.unit) || { id: e.unit, side: e.side, unit: e.unitKey, count: e.count, hp: D.UNITS[e.unitKey].hp, hex: e.hex };
          var nf = makeFig({ id: e.unit, side: e.side, unit: e.unitKey, count: e.count, hp: D.UNITS[e.unitKey].hp, hex: e.hex });
          if (nf) {
            nf.count = e.count; drawPlate(nf);
            var p = hexXZ(e.hex); ringFx(p[0], p[1], '#e0b870', 0.4, 2.2, 0.9);
            await Promise.race([nf.h.ready, wait(3)]);
            nf.h.play('spawn'); busy(0.8);
            var en = nearestEnemy(nf); if (en) faceFig(nf, en, true);
          }
          log(e.count + ' ' + D.UNITS[e.unitKey].name + ' answer the call');
          await wait(0.5); break;
        }
        case 'end': break;
      }
    }

    async function playMove(e, f) {
      await settle();
      if (!f) return;
      var path = e.path;
      if (e.fly) {
        var a = hexXZ(path[0]), z = hexXZ(path[path.length - 1]), dist = Math.hypot(z[0] - a[0], z[1] - a[1]);
        faceTo(f, z[0], z[1]);
        f.h.play('walk');
        var up = 0.5 + Math.min(1.4, dist * 0.12);
        await tween(0.4 + dist * 0.075, function (k) {
          var kk = ease(k); f.x = lerp(a[0], z[0], kk); f.z = lerp(a[1], z[1], kk); f.y = Math.sin(Math.PI * k) * up; placeFig(f);
        });
        f.y = 0; placeFig(f);
      } else {
        f.h.play('walk');
        var stepT = 0.24 + Math.min(0.08, f.height * 0.03);
        for (var i = 1; i < path.length; i++) {
          var p0 = [f.x, f.z], p1 = hexXZ(path[i]);
          faceTo(f, p1[0], p1[1]);
          await tween(stepT, function (k) { f.x = lerp(p0[0], p1[0], k); f.z = lerp(p0[1], p1[1], k); placeFig(f); });
          if (closed) return;
        }
      }
      f.hex = path[path.length - 1];
      var p = hexXZ(f.hex); f.x = p[0]; f.z = p[1]; f.y = 0; placeFig(f);
      f.h.play('idle');
    }

    var lastStrike = { att: null, def: null };
    async function playStrike(e, f) {
      await settle();
      var t = figOf(e.target);
      if (!f || !t) return;
      faceFig(f, t); if (e.type === 'attack' && e.strike === 1) faceFig(t, f);
      await wait(0.08);
      var useBreath = e.type === 'attack' && B.has(B.stack(b, e.unit) || { unit: f.key }, 'breath') && f.h.anims.indexOf('breath') >= 0;
      var clip = useBreath ? 'breath' : 'attack';
      var dur = f.h.play(clip), hit = f.h.hitTime(clip) || dur * 0.4;
      lastStrike = { att: f, def: t };
      if (useBreath) {
        var c = chest(f), tc = chest(t);
        await wait(hit * 0.6);
        for (var i = 0; i < 18; i++) {
          var k = i / 18; glow(lerp(c.x, tc.x, 0.2), c.y + 0.1, lerp(c.z, tc.z, 0.2), '#ff8a30', { vx: (tc.x - c.x) * (1.4 + Math.random()), vy: (Math.random() - 0.4) * 0.6, vz: (tc.z - c.z) * (1.4 + Math.random()) + (Math.random() - 0.5) * 0.6, life: 0.5 + Math.random() * 0.3, size: 0.3 + Math.random() * 0.3, size1: 0.5 });
        }
        flash(tc.x, tc.y + 0.4, tc.z, '#ff8a30', 3, 0.6);
        await wait(hit * 0.4);
      } else await wait(hit);
      busy(Math.max(0.05, dur - hit));
      log(nameOf(e.unit) + (e.type === 'retaliate' ? ' strike back at ' : ' attack ') + nameOf(e.target) + (e.strike > 1 ? ' again' : ''));
    }

    async function playShot(e, f) {
      await settle();
      var t = figOf(e.target);
      if (!f || !t) return;
      faceFig(f, t);
      await wait(0.08);
      var shot = SHOTS[f.key] || (f.h.weapon === 'xbow' ? 'bolt' : f.h.weapon === 'staff' ? { magic: '#9ad8ff' } : 'arrow');
      if (f.h.weapon === 'bow' && typeof shot !== 'object') shot = 'arrow';
      var magic = typeof shot === 'object';
      var clip = magic && f.h.anims.indexOf('cast') >= 0 ? 'cast' : 'attack';
      var dur = f.h.play(clip), hit = clip === 'cast' ? dur * 0.5 : (f.h.hitTime('attack') || dur * 0.4);
      await wait(hit);
      busy(Math.max(0.05, dur - hit));
      var a = chest(f), z = chest(t);
      var fwd = new T.Vector3(z.x - a.x, 0, z.z - a.z).normalize();
      a.add(fwd.clone().multiplyScalar(Math.max(0.2, f.h.radius * f.scale * 0.6)));
      var dist = a.distanceTo(z);
      log(nameOf(e.unit) + ' shoot at ' + nameOf(e.target) + (e.penalty ? ' (long range, half damage)' : ''));
      if (magic) await magicBolt(a, z, shot.magic, shot.big ? 0.55 : 0.35, 0.18 + dist * 0.035);
      else await missile(shot, a, z, dist);
    }
    var _v1 = new T.Vector3(), _v2 = new T.Vector3();
    async function missile(kind, a, z, dist) {
      var g = D3.projectile(kind);
      g.scale.setScalar(kind === 'arrow' ? 2.0 : 2.2);
      scene.add(g); inFlight++;
      var arc = Math.min(1.6, dist * 0.09), dur = 0.22 + dist * 0.04;
      var prev = a.clone();
      await tween(dur, function (k) {
        var x = lerp(a.x, z.x, k), y = lerp(a.y, z.y, k) + Math.sin(Math.PI * k) * arc, zz = lerp(a.z, z.z, k);
        g.position.set(x, y, zz);
        _v1.set(x - prev.x, y - prev.y, zz - prev.z); if (_v1.lengthSq() > 1e-8) D3.aim(g, _v1.normalize());
        prev.set(x, y, zz);
        glow(x, y, zz, '#fff2d0', { life: 0.22, size: 0.09, size1: 0.01 });
      });
      scene.remove(g); inFlight--;
      g.traverse(function (m) { if (m.isMesh && m.geometry && !m.geometry.userData.shared) { /* the game's ammo geometry is cached: leave it */ } });
    }
    async function magicBolt(a, z, col, size, dur) {
      if (skipping) return;
      var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: new T.Color(col), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.scale.setScalar(size * 1.6); scene.add(sp); inFlight++;
      var core = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffffff, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      core.scale.setScalar(size * 0.6); scene.add(core);
      var fl = fxLights[1]; fl.l.color.set(col); fl.until = animT + dur + 0.05; fl.t0 = animT; fl.k0 = 0;
      await tween(dur, function (k) {
        var x = lerp(a.x, z.x, k), y = lerp(a.y, z.y, k) + Math.sin(Math.PI * k) * 0.25, zz = lerp(a.z, z.z, k);
        sp.position.set(x, y, zz); core.position.set(x, y, zz); fl.l.position.set(x, y, zz); fl.l.intensity = 2.5;
        if (Math.random() < 0.9) glow(x, y, zz, col, { life: 0.35, size: size * 0.9, size1: 0.02, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3 });
      });
      fl.l.intensity = 0; fl.until = 0;
      scene.remove(sp); scene.remove(core); sp.material.dispose(); core.material.dispose(); inFlight--;
      glowBurst(z.x, z.y, z.z, col, 18, 1.6);
      flash(z.x, z.y + 0.3, z.z, col, 3.5, 0.45);
    }
    function ringFx(x, z, col, r0, r1, dur, y0, y1) {
      var m = new T.Mesh(planeGeo, new T.MeshBasicMaterial({ map: ringTex, color: new T.Color(col), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      m.position.set(x, 0.03, z); m.renderOrder = 6; world.add(m);
      return tween(dur, function (k) { var s = lerp(r0, r1, ease(k)); m.scale.set(s, 1, s); m.position.y = lerp(y0 || 0.03, y1 || 0.03, k); m.material.opacity = k < 0.2 ? k / 0.2 : (1 - k) / 0.8; })
        .then(function () { world.remove(m); m.material.dispose(); });
    }

    async function playDamage(e, f) {
      if (!f) return;
      var u = f.unit, killed = e.killed, dies = e.count <= 0;
      f.count = e.count; f.hp = e.hp; drawPlate(f);
      if (!dies) { f.h.play('hurt', { strength: clamp(e.dmg / Math.max(1, u.hp * 2), 0.3, 1) }); }
      var c = chest(f);
      var bloodless = BLOODLESS.test(u.model) || B.has({ unit: f.key }, 'undead');
      if (e.spell === 'firebolt' || e.spell === 'meteor') bursts.burst(c.x, c.y, c.z, '#ff8a30', 16, 1.3);
      else if (e.spell === 'lightning') bursts.burst(c.x, c.y, c.z, '#cfe8ff', 16, 1.4);
      else bursts.burst(c.x, c.y, c.z, bloodless ? '#cfc6b0' : '#7a1208', 12 + Math.min(14, killed * 2), 1.1);
      floatOn(f, '-' + e.dmg + (killed ? '  \u2620' + killed : ''), e.lucky ? '#ffd060' : '#ff6a50');
      if (e.lucky) { floatOn(f, 'Lucky strike!', '#ffd060', { small: true, dx: 0, rise: 1.1 }); }
      var src = e.source === 'spell' ? 'The spell' : nameOf(e.source);
      log(src + ' deal' + (e.source === 'spell' ? 's ' : ' ') + e.dmg + ' damage to ' + u.name + (e.breath ? ' (breath)' : '') + (e.lucky ? ' - lucky!' : '') + (killed ? ', ' + killed + ' perish' : ''));
      if (!dies) busy(0.2);
      await wait(0.12);
    }

    async function playDeath(e, f) {
      if (!f) return;
      f.alive = false; dropPlate(f);
      var src = lastStrike.def === f ? lastStrike.att : null;
      var from = [0, 1];
      if (src) {
        var dx = src.x - f.x, dz = src.z - f.z, cy = Math.cos(f.yaw), sy = Math.sin(f.yaw);
        var lx = cy * dx - sy * dz, lz = sy * dx + cy * dz, l = Math.hypot(lx, lz) || 1; from = [lx / l, lz / l];
      }
      f.h.play('death', { dmg: 6, maxHp: 10, from: from });
      log(f.unit.name + ' are destroyed');
      delete figs[f.id];
      f.deadAt = animT; corpses.push(f);
      busy(0.5);
      await wait(0.25);
    }
    function sweepCorpses() {
      corpses = corpses.filter(function (f) {
        if (f.fading) { if (animT - f.fadeAt > 1.0) { try { f.h.dispose(); } catch (e) { /* ignore */ } return false; } return true; }
        if (animT - f.deadAt > 5) { f.fading = true; f.fadeAt = animT; try { f.h.play('fade'); } catch (e) { /* ignore */ } }
        return true;
      });
    }
    var sweepIv = setInterval(function () { if (!closed) sweepCorpses(); }, 500);

    async function playSpell(e) {
      await settle();
      var sp = D.SPELLS[e.spell], col = SPELL_COL[e.spell] || '#ffffff', hf = heroFig[e.side];
      var hName = (b.sides[e.side].hero && b.sides[e.side].hero.name) || sideName[e.side];
      var tf = typeof e.target === 'number' && sp.target !== 'hex' ? figOf(e.target) : null;
      log(hName + ' casts ' + (sp ? sp.name : e.spell) + (tf ? ' on ' + tf.unit.name : ''));
      banner(sp ? sp.name : e.spell, 1.0);
      drawHeroes();
      var origin = new T.Vector3(e.side ? 9 : -9, 2.0, -0.6);
      if (hf) {
        var d = hf.h.play('cast'); hf.h.update(0);
        glowBurst(hf.x, 1.6, hf.z, col, 20, 1.0, { g: -1.5 });
        flash(hf.x, 2, hf.z, col, 2.5, 0.6);
        await wait(Math.min(0.55, d * 0.55));
      } else await wait(0.2);
      var tc = tf ? chest(tf) : null;
      switch (e.spell) {
        case 'firebolt':
          if (tc) await magicBolt(origin, tc, col, 0.6, 0.45);
          break;
        case 'lightning':
          if (tc) await lightning(tc);
          break;
        case 'heal':
          if (tf) { ringFx(tf.x, tf.z, col, 0.5, 1.6, 0.9); for (var i = 0; i < 26; i++) glow(tf.x + (Math.random() - 0.5) * 0.7, 0.1 + Math.random() * 0.4, tf.z + (Math.random() - 0.5) * 0.7, col, { vy: 0.8 + Math.random() * 0.9, life: 0.9 + Math.random() * 0.5, size: 0.15, size1: 0.05 }); flash(tf.x, 1, tf.z, col, 2, 0.8); await wait(0.45); }
          break;
        case 'haste': case 'shield': case 'slow':
          if (tf) {
            var up = e.spell !== 'slow';
            ringFx(tf.x, tf.z, col, 1.6, 0.9, 0.8, up ? 0.05 : Math.max(0.6, tf.height), up ? Math.max(0.6, tf.height) : 0.05);
            ringFx(tf.x, tf.z, col, 0.6, 1.8, 0.7);
            for (var j = 0; j < 18; j++) { var a = j / 18 * 6.283; glow(tf.x + Math.cos(a) * 0.5, up ? 0.1 : tf.height, tf.z + Math.sin(a) * 0.5, col, { vy: up ? 1.2 : -0.6, life: 0.7, size: 0.16 }); }
            flash(tf.x, 1, tf.z, col, 1.8, 0.7);
            await wait(0.45);
          }
          break;
        case 'summon': {
          var side = e.side, p = hexXZ(B.idx(side ? W - 2 : 1, (H / 2) | 0));
          ringFx(p[0], p[1], col, 0.3, 2.6, 1.0); glowBurst(p[0], 0.2, p[1], col, 26, 1.4, { g: -1 });
          await wait(0.4);
          break;
        }
        case 'meteor': {
          var hexes = [e.target].concat(B.neighbors(e.target));
          var falls = hexes.map(function (hx, n) {
            var q = hexXZ(hx);
            return wait(n * 0.1).then(function () { return magicBolt(new T.Vector3(q[0] - 2.2, 7, q[1] - 2.6), new T.Vector3(q[0], 0.15, q[1]), col, 0.85, 0.62); })
              .then(function () { bursts.burst(q[0], 0.1, q[1], '#5a4a3a', 18, 1.8); glowBurst(q[0], 0.2, q[1], '#ffb040', 16, 2.2); ringFx(q[0], q[1], '#ff8a30', 0.3, 1.5, 0.6); });
          });
          await Promise.all(falls);
          shake = 0.35;
          break;
        }
        default:
          if (tc) { glowBurst(tc.x, tc.y, tc.z, col, 20, 1.2); await wait(0.3); }
      }
    }
    async function lightning(tc) {
      if (skipping) return;
      var pts = [], top = new T.Vector3(tc.x + 1.2, 10, tc.z - 2.2), n = 14;
      for (var i = 0; i <= n; i++) { var k = i / n; pts.push(new T.Vector3(lerp(top.x, tc.x, k) + (i && i < n ? (Math.random() - 0.5) * 0.7 : 0), lerp(top.y, tc.y, k), lerp(top.z, tc.z, k) + (i && i < n ? (Math.random() - 0.5) * 0.7 : 0))); }
      var geo = new T.BufferGeometry().setFromPoints(pts);
      var mat = new T.LineBasicMaterial({ color: 0xdff0ff, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
      var line = new T.Line(geo, mat); scene.add(line);
      pts.forEach(function (p, i2) { if (i2 % 2 === 0) glow(p.x, p.y, p.z, '#a8d8ff', { life: 0.35, size: 0.5, size1: 0.2 }); });
      flash(tc.x, tc.y + 1, tc.z, '#c8e4ff', 6, 0.5); shake = 0.25;
      glowBurst(tc.x, tc.y, tc.z, '#cfe8ff', 24, 2);
      await tween(0.35, function (k) { mat.opacity = 1 - k; });
      scene.remove(line); geo.dispose(); mat.dispose();
    }

    // ---------------------------------------------------------------- the human's turn
    var inputRes = null, acts = null, mode = 'none', spellKey = null, pendingTap = null, hoverCand = null;
    function isHumanTurn() { var s = B.stack(b, b.active); return !!s && human[s.side] && !auto && !b.over; }
    function setButtons() {
      var my = phase === 'input' && acts;
      btn.wait.disabled = !(my && acts.wait);
      btn.defend.disabled = !my;
      var s = B.stack(b, b.active), sd = s ? b.sides[s.side] : null;
      btn.spell.disabled = !(my && sd && sd.hero && !sd.cast && sd.hero.spells.length);
      btn.auto.classList.toggle('on', auto);
      btn.speed.textContent = speed + 'x';
      btn.skip.disabled = phase === 'end' || phase === 'loading';
      btn.wait.style.display = btn.defend.style.display = btn.spell.style.display = (human[0] || human[1]) ? '' : 'none';
    }
    function humanTurn() {
      return new Promise(function (res) {
        inputRes = res; phase = 'input'; mode = 'act'; spellKey = null; pendingTap = null;
        acts = B.actions(b);
        skipping = false;
        setButtons(); showChoices(); drawHeroes();
      });
    }
    function finishInput(evs) {
      var r = inputRes; inputRes = null; mode = 'none'; acts = null; pendingTap = null; hoverCand = null;
      phase = 'play'; tip(null); clearFills(); pushFills(); arrowMesh.visible = false; bookEl.classList.add('dhb-hidden');
      setButtons();
      if (r) r(evs);
    }
    function doAct(action) {
      var evs;
      try { evs = B.act(b, action); }
      catch (err) { log('Cannot do that: ' + (err && err.message || err)); return false; }
      finishInput(evs); return true;
    }
    function showChoices(c) {
      clearFills();
      var s = B.stack(b, b.active);
      if (mode === 'act' && acts && s) {
        acts.move.forEach(function (hx) { setFill(hx, 1.0, 0.84, 0.45, 0.3); });
        Object.keys(acts.attack).forEach(function (id) { var t = B.stack(b, +id); if (t) setFill(t.hex, 1.0, 0.3, 0.2, 0.3); });
        acts.shoot.forEach(function (id) { var t = B.stack(b, id); if (t) setFill(t.hex, 1.0, 0.45, 0.2, 0.34); });
        setFill(s.hex, 1.0, 0.82, 0.3, 0.32);
      }
      if (mode === 'spell' && spellKey) {
        var sp = D.SPELLS[spellKey];
        b.stacks.forEach(function (t) { if (t.alive && sp.target !== 'hex' && B.canTarget(b, s.side, spellKey, t.id)) setFill(t.hex, 0.75, 0.5, 1.0, 0.32); });
      }
      if (c) {
        if (c.kind === 'move' && c.path) c.path.forEach(function (hx, i) { if (i) setFill(hx, 1.0, 0.92, 0.6, i === c.path.length - 1 ? 0.62 : 0.32); });
        if (c.kind === 'attack') { if (c.path) c.path.forEach(function (hx, i) { if (i) setFill(hx, 1.0, 0.92, 0.6, 0.3); }); setFill(c.from, 1.0, 0.9, 0.5, 0.55); var t = B.stack(b, c.target); if (t) setFill(t.hex, 1.0, 0.25, 0.15, 0.55); }
        if (c.kind === 'shoot') { var t2 = B.stack(b, c.target); if (t2) setFill(t2.hex, 1.0, 0.4, 0.1, 0.6); }
        if (c.kind === 'cast' && c.hexes) c.hexes.forEach(function (hx) { setFill(hx, 0.85, 0.55, 1.0, 0.5); });
      }
      pushFills();
      if (c && c.kind === 'attack') {
        var a = hexXZ(c.from), tt = B.stack(b, c.target), q = hexXZ(tt.hex);
        arrowMesh.visible = true; arrowMesh.position.set(lerp(a[0], q[0], 0.42), 0.03, lerp(a[1], q[1], 0.42));
        arrowMesh.rotation.y = Math.atan2(q[0] - a[0], q[1] - a[1]) + Math.PI;
      } else arrowMesh.visible = false;
    }
    function killsOf(t, dmg) {
      var u = D.UNITS[t.unit]; if (dmg < t.hp) return 0;
      return Math.min(t.count, 1 + Math.floor((dmg - t.hp) / u.hp));
    }
    function tipFor(c) {
      var s = B.stack(b, b.active);
      if (!c) return null;
      var hint = isTouch ? '<div class="hint">Tap again to confirm</div>' : '';
      if (c.kind === 'move') { var nd = B.dist(s.hex, c.to); return '<b>' + (B.has(s, 'flying') ? 'Fly' : 'Move') + '</b> ' + nd + ' hex' + (nd > 1 ? 'es' : '') + hint; }
      if (c.kind === 'attack' || c.kind === 'shoot') {
        var t = B.stack(b, c.target), u = D.UNITS[t.unit], ranged = c.kind === 'shoot';
        var dmg = B.expectedDamage(b, s, t, { ranged: ranged }), u0 = D.UNITS[s.unit];
        var lo = Math.max(1, Math.floor(dmg * u0.dmg[0] * 2 / (u0.dmg[0] + u0.dmg[1]))), hi = Math.floor(dmg * u0.dmg[1] * 2 / (u0.dmg[0] + u0.dmg[1]));
        var k = killsOf(t, dmg);
        var html = '<b>' + (ranged ? 'Shoot' : 'Attack') + '</b> ' + esc(u.name) + ' &times;' + t.count + '<br>Damage ' + lo + (hi > lo ? '&ndash;' + hi : '') + ', kills ~' + k;
        if (ranged && B.dist(s.hex, t.hex) > B.LONG_RANGE) html += '<br><span class="bad">Long range: half damage</span>';
        if (!ranged && B.has(s, 'ranged')) html += '<br><span class="bad">Shooter in melee: half damage</span>';
        if (!ranged && t.retaliations > 0 && !B.has(s, 'noRetaliation') && t.count - k > 0) {
          var left = { unit: t.unit, count: t.count - k, side: t.side, buffs: t.buffs, defending: false, hex: t.hex };
          var back = B.expectedDamage(b, left, s, {});
          html += '<br><span class="bad">Strikes back ~' + Math.round(back) + ' (kills ~' + killsOf(s, back) + ')</span>';
        } else if (!ranged) html += '<br><span class="ok">No strike back</span>';
        return html + hint;
      }
      if (c.kind === 'cast') { var sp = D.SPELLS[c.spell]; return '<b>' + esc(sp.name) + '</b>' + (c.target != null && c.kind2 !== 'hex' ? ' on ' + esc(nameOf(c.target)) : '') + hint; }
      if (c.kind === 'info') {
        var st = B.stack(b, c.target), uu = D.UNITS[st.unit];
        return '<b>' + esc(uu.name) + '</b> &times;' + st.count + '<br>HP ' + st.hp + '/' + uu.hp + ' &middot; Atk ' + B.attackOf(b, st) + ' &middot; Def ' + B.defenseOf(b, st) + '<br>Dmg ' + uu.dmg[0] + '&ndash;' + uu.dmg[1] + ' &middot; Speed ' + B.speed(b, st) +
          (uu.abilities.length ? '<br><span class="hint">' + uu.abilities.map(function (a) { return a.replace(/([A-Z])/g, ' $1').toLowerCase(); }).join(', ') + '</span>' : '') +
          (st.buffs.length ? '<br><span class="hint">' + st.buffs.map(function (f) { return (D.SPELLS[f.spell] || {}).name + ' (' + f.rounds + ')'; }).join(', ') + '</span>' : '');
      }
      return null;
    }
    function tip(html, x, y) {
      if (!html) { tipEl.style.display = 'none'; return; }
      tipEl.innerHTML = html; tipEl.style.display = 'block';
      var w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      var tx = clamp(x + 18, 4, vw - w - 4), ty = clamp(y - h - 14, 70, vh - h - 70);
      if (ty < 70) ty = y + 20;
      tipEl.style.left = tx + 'px'; tipEl.style.top = ty + 'px';
    }

    // what is under the pointer: a figure's body first, else the hex on the ground
    var ray = new T.Raycaster(), ndc = new T.Vector2(), groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitP = new T.Vector3();
    var boxTmp = new T.Box3();
    function pickAt(px, py) {
      ndc.set(px / vw * 2 - 1, -(py / vh) * 2 + 1); ray.setFromCamera(ndc, cam);
      var best = null, bd = 1e9;
      for (var k in figs) {
        var f = figs[k]; if (!f.alive || !f.ready) continue;
        var r = Math.max(0.28, Math.min(0.6, f.h.radius * f.scale * 0.7)), hgt = Math.max(0.4, f.height);
        boxTmp.min.set(f.x - r, f.y, f.z - r); boxTmp.max.set(f.x + r, f.y + hgt, f.z + r);
        var p = ray.ray.intersectBox(boxTmp, hitP);
        if (p) { var d = p.distanceTo(cam.position); if (d < bd) { bd = d; best = f; } }
      }
      var gh = ray.ray.intersectPlane(groundPlane, hitP) ? xzHex(hitP.x, hitP.z) : -1;
      if (best) {
        // a body in front of a lit empty hex: the hex wins when the pointer is on that hex's floor and not high on the body
        return { fig: best, hex: best.hex, gh: gh };
      }
      return { fig: null, hex: gh, gh: gh };
    }
    function attackFrom(t, list, px, py) {
      if (list.length === 1) return list[0];
      var ft = figs[t.id], c = toScreen(ft.x, Math.max(0.25, ft.height * 0.4), ft.z), vx = px - c.x, vy = py - c.y, vl = Math.hypot(vx, vy);
      if (vl < 5) return list[0];
      var best = list[0], bs = -2, q = toScreen(ft.x, 0, ft.z);
      list.forEach(function (hx) { var p = hexXZ(hx), s = toScreen(p[0], 0, p[1]), dx = s.x - q.x, dy = s.y - q.y, dl = Math.hypot(dx, dy) || 1, sc = (dx * vx + dy * vy) / (dl * vl); if (sc > bs) { bs = sc; best = hx; } });
      return best;
    }
    function candidateAt(px, py) {
      var s = B.stack(b, b.active); if (!s || !acts) return null;
      var pk = pickAt(px, py), tgt = pk.fig ? B.stack(b, pk.fig.id) : (pk.hex >= 0 ? B.stackAt(b, pk.hex) : null);
      if (mode === 'spell') {
        var sp = D.SPELLS[spellKey];
        if (sp.target === 'hex') { if (pk.gh < 0 && pk.hex < 0) return null; var hx = pk.gh >= 0 ? pk.gh : pk.hex; return { kind: 'cast', spell: spellKey, target: hx, kind2: 'hex', hexes: [hx].concat(B.neighbors(hx)), key: 'c' + hx }; }
        if (tgt && B.canTarget(b, s.side, spellKey, tgt.id)) return { kind: 'cast', spell: spellKey, target: tgt.id, key: 'c' + tgt.id };
        return null;
      }
      var groundMove = pk.gh >= 0 && acts.move.indexOf(pk.gh) >= 0 && pk.fig && pk.gh !== pk.fig.hex;
      if (tgt && tgt.side !== s.side) {
        if (acts.shoot.indexOf(tgt.id) >= 0) return { kind: 'shoot', target: tgt.id, key: 's' + tgt.id };
        var list = acts.attack[tgt.id];
        if (list && list.length) { var from = attackFrom(tgt, list, px, py); return { kind: 'attack', target: tgt.id, from: from, path: from === s.hex ? [s.hex] : B.path(b, s.id, from), key: 'a' + tgt.id + ':' + from }; }
        if (!groundMove) return { kind: 'info', target: tgt.id, key: 'i' + tgt.id };
      } else if (tgt && !groundMove) return { kind: 'info', target: tgt.id, key: 'i' + tgt.id };
      var h2 = groundMove ? pk.gh : pk.hex;
      if (h2 >= 0 && acts.move.indexOf(h2) >= 0) return { kind: 'move', to: h2, path: B.path(b, s.id, h2), key: 'm' + h2 };
      return null;
    }
    function execute(c) {
      if (!c) return;
      if (c.kind === 'move') doAct({ type: 'move', to: c.to });
      else if (c.kind === 'attack') doAct({ type: 'attack', target: c.target, from: c.from });
      else if (c.kind === 'shoot') doAct({ type: 'shoot', target: c.target });
      else if (c.kind === 'cast') doAct({ type: 'cast', spell: c.spell, target: c.target });
    }
    function hover(px, py) {
      if (phase !== 'input' || pendingTap) return;
      var c = candidateAt(px, py); hoverCand = c;
      showChoices(c && c.kind !== 'info' ? c : null);
      var html = tipFor(c);
      tip(html, px, py);
      cv.style.cursor = c && c.kind !== 'info' ? 'pointer' : 'default';
    }
    function tap(px, py, touch) {
      if (phase !== 'input') return;
      var c = candidateAt(px, py);
      if (!touch) { if (c && c.kind !== 'info') execute(c); return; }
      if (c && c.kind !== 'info' && pendingTap && pendingTap.key === c.key) { execute(c); return; }
      pendingTap = c && c.kind !== 'info' ? c : null;
      showChoices(pendingTap);
      tip(tipFor(c), px, py);
    }

    // pointer: drag turns the camera, pinch or wheel zooms, a click or tap acts
    var ptrs = {}, drag = null, pinch0 = null;
    function onDown(ev) {
      cv.setPointerCapture && cv.setPointerCapture(ev.pointerId);
      ptrs[ev.pointerId] = { x: ev.offsetX, y: ev.offsetY, x0: ev.offsetX, y0: ev.offsetY, type: ev.pointerType, btn: ev.button };
      if (ev.pointerType === 'touch') isTouch = true;
      var ids = Object.keys(ptrs);
      if (ids.length === 1) drag = { x: ev.offsetX, y: ev.offsetY, yaw: camYaw, pitch: camPitch, moved: false, pan: ev.button === 2 || ev.button === 1, tx: target.x, tz: target.z };
      else if (ids.length === 2) { var a = ptrs[ids[0]], c = ptrs[ids[1]]; pinch0 = { d: Math.hypot(a.x - c.x, a.y - c.y), z: zoom, mx: (a.x + c.x) / 2, my: (a.y + c.y) / 2, tx: target.x, tz: target.z }; if (drag) drag.moved = true; }
    }
    function onMove(ev) {
      var p = ptrs[ev.pointerId];
      if (!p) { if (ev.pointerType === 'mouse') hover(ev.offsetX, ev.offsetY); return; }
      p.x = ev.offsetX; p.y = ev.offsetY;
      var ids = Object.keys(ptrs);
      if (ids.length >= 2 && pinch0) {
        var a = ptrs[ids[0]], c = ptrs[ids[1]], d = Math.hypot(a.x - c.x, a.y - c.y);
        setView(camYaw, camPitch, pinch0.z * pinch0.d / Math.max(20, d));
        var mx = (a.x + c.x) / 2 - pinch0.mx, my = (a.y + c.y) / 2 - pinch0.my; panBy(pinch0, mx, my);
        return;
      }
      if (drag) {
        var dx = ev.offsetX - drag.x, dy = ev.offsetY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > (p.type === 'touch' ? 10 : 5)) { drag.moved = true; tip(null); }
        if (drag.moved) {
          if (drag.pan) panBy(drag, dx, dy);
          else setView(drag.yaw - dx * 0.006, drag.pitch + dy * 0.005, zoom);
        }
      }
    }
    function panBy(o, dx, dy) {
      var d = baseDist * zoom, k = d * 2 * Math.tan(FOV * Math.PI / 360) / vh;
      var cx = Math.cos(camYaw), sx = Math.sin(camYaw);
      var wx = -dx * k * cx - dy * k * sx / Math.max(0.5, Math.sin(camPitch)), wz = dx * k * sx - dy * k * cx / Math.max(0.5, Math.sin(camPitch));
      target.x = clamp(o.tx + wx, -7, 7); target.z = clamp(o.tz + wz, -4.5, 5);
    }
    function onUp(ev) {
      var p = ptrs[ev.pointerId]; delete ptrs[ev.pointerId];
      var left = Object.keys(ptrs).length;
      if (left < 2) pinch0 = null;
      if (!p) return;
      if (drag && !drag.moved && left === 0 && p.btn !== 2) tap(ev.offsetX, ev.offsetY, p.type === 'touch' || p.type === 'pen');
      if (left === 0) drag = null;
    }
    function onWheel(ev) { ev.preventDefault(); setView(camYaw, camPitch, zoom * Math.exp(ev.deltaY * 0.0012)); }
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse' && !ptrs[ev.pointerId]) { tip(null); if (phase === 'input' && !pendingTap) showChoices(null); } });
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    cv.addEventListener('dblclick', function () { setView(yaw0, 0.74, 1); target.set(0, 0, 0.35); });

    // buttons
    barEl.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('button'); if (!a || a.disabled) return;
      action(a.getAttribute('data-a'));
    });
    function action(a) {
      if (a === 'wait' && phase === 'input' && acts && acts.wait) doAct({ type: 'wait' });
      else if (a === 'defend' && phase === 'input') doAct({ type: 'defend' });
      else if (a === 'spell' && phase === 'input') openBook();
      else if (a === 'auto') {
        auto = !auto; setButtons();
        if (auto && phase === 'input') { var evs = B.aiAct(b); finishInput(evs); }
      } else if (a === 'speed') {
        speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; try { localStorage.dh_battle_speed = speed; } catch (e) { /* ignore */ }
        setButtons();
      } else if (a === 'skip') { if (phase === 'play') { skipping = true; flushAll(); } }
    }
    function onKey(ev) {
      if (closed || ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
      var k = ev.key.toLowerCase();
      if (k === 'w') action('wait'); else if (k === 'd') action('defend'); else if (k === 's') action('spell'); else if (k === 'a') action('auto');
      else if (k === ' ') { ev.preventDefault(); action('skip'); }
      else if (k === 'escape') { if (!bookEl.classList.contains('dhb-hidden')) bookEl.classList.add('dhb-hidden'); else if (mode === 'spell') { mode = 'act'; spellKey = null; showChoices(); tip(null); } pendingTap = null; }
    }
    addEventListener('keydown', onKey);

    function openBook() {
      var s = B.stack(b, b.active), sd = b.sides[s.side], h = sd.hero; if (!h || sd.cast) return;
      var html = '<h2>' + esc(h.name || 'Spell book') + '</h2><div style="text-align:center;color:#9ab8ff;margin-bottom:6px">Mana ' + h.mana + '</div>';
      h.spells.forEach(function (k) {
        var sp = D.SPELLS[k]; if (!sp) return;
        var amt = B.spellAmount(sp, h), can = h.mana >= sp.mana && hasTarget(s.side, k);
        var desc = sp.kind === 'damage' ? amt + ' damage to one enemy' : sp.kind === 'area' ? amt + ' damage to a hex and its neighbours (friend and foe)' : sp.kind === 'heal' ? 'heals ' + amt + ' and raises the fallen' :
          sp.kind === 'summon' ? 'calls ' + Math.max(1, Math.round(amt)) + ' ' + D.UNITS[sp.unit].name + 's' : (sp.amount > 0 ? '+' : '') + sp.amount + ' ' + ({ spd: 'speed', def: 'defense', atk: 'attack' }[sp.stat] || sp.stat) + ' for ' + Math.max(2, h.pow) + ' rounds';
        html += '<button class="dhb-btn dhb-spell" data-k="' + k + '"' + (can ? '' : ' disabled') + '><span>' + esc(sp.name) + '<small>' + esc(desc) + '</small></span><span class="mn">' + sp.mana + ' mana</span></button>';
      });
      html += '<button class="dhb-btn" data-k="" style="width:100%;margin-top:6px">Close</button>';
      bookEl.innerHTML = html; bookEl.classList.remove('dhb-hidden');
    }
    function hasTarget(side, k) {
      var sp = D.SPELLS[k]; if (sp.target === 'none' || sp.target === 'hex') return true;
      return b.stacks.some(function (t) { return t.alive && B.canTarget(b, side, k, t.id); });
    }
    bookEl.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('button'); if (!a || a.disabled) return;
      var k = a.getAttribute('data-k'); bookEl.classList.add('dhb-hidden');
      if (!k) return;
      var sp = D.SPELLS[k];
      if (sp.target === 'none') { doAct({ type: 'cast', spell: k, target: null }); return; }
      mode = 'spell'; spellKey = k; pendingTap = null; showChoices();
      tip('<b>' + esc(sp.name) + '</b><br>' + (sp.target === 'hex' ? 'Pick a hex' : sp.target === 'enemy' ? 'Pick an enemy stack' : 'Pick one of your stacks') + '<div class="hint">Esc or the Spell button to cancel</div>', vw / 2 - 100, vh - 80);
    });

    // ---------------------------------------------------------------- the end
    function showEnd(res) {
      return new Promise(function (resolve) {
        phase = 'end'; setButtons(); activeRing.visible = false; clearFills(); pushFills();
        var hs = human[0] !== human[1] ? (human[0] ? 0 : 1) : -1;
        var title = hs >= 0 ? (res.winner === hs ? 'Victory' : 'Defeat') : esc(sideName[res.winner]) + ' wins';
        var why = res.reason === 'destroyed' ? 'The enemy army is destroyed.' : res.reason === 'rounds' ? 'The battle ran its course; the stronger army holds the field.' : 'The battle stalled.';
        if (hs >= 0 && res.winner !== hs && res.reason === 'destroyed') why = 'Your army is destroyed.';
        var col = function (side) {
          var sd = res.sides[side], h = '<div class="dhb-col"><h3 style="color:' + sideCol[side] + '">' + esc(sideName[side]) + (res.winner === side ? ' &mdash; victorious' : '') + '</h3>';
          if (!sd.losses.length) h += '<div class="dhb-loss" style="color:#9cff9a">No losses</div>';
          sd.losses.forEach(function (l) { var u = D.UNITS[l.unit], pic = portraits[u.model]; h += '<div class="dhb-loss"><i style="' + (pic ? 'background-image:url(' + pic + ')' : '') + '"></i>' + esc(u.name) + ' <span style="color:#ff8a70">&minus;' + l.count + '</span></div>'; });
          if (b.sides[side].hero) h += '<div class="dhb-xp">+' + sd.xp + ' xp</div>';
          return h + '</div>';
        };
        endEl.innerHTML = '<div class="dhb-end"><h2 style="color:' + (hs < 0 || res.winner === hs ? '#f0c860' : '#ff7a6a') + '">' + title + '</h2><div class="why">' + why + ' (' + res.rounds + ' rounds)</div>' +
          '<div class="dhb-cols">' + col(0) + col(1) + '</div><button class="dhb-btn dhb-continue" style="width:100%;margin-top:12px">Continue</button></div>';
        endEl.classList.remove('dhb-hidden'); dimEl.classList.remove('dhb-hidden');
        endEl.querySelector('.dhb-continue').addEventListener('click', function () { resolve(); });
      });
    }

    // ---------------------------------------------------------------- start: load, build, run
    var resultVal = null;
    async function start() {
      resize();
      raf = requestAnimationFrame(frame);
      drawHeroes(); setButtons();
      var models = [];
      b.stacks.forEach(function (s) { var m = D.UNITS[s.unit].model; if (models.indexOf(m) < 0) models.push(m); });
      [0, 1].forEach(function (side) {
        var h = b.sides[side].hero;
        if (h && h.spells.indexOf('summon') >= 0) { var m = D.UNITS[D.SPELLS.summon.unit].model; if (models.indexOf(m) < 0) models.push(m); }
      });
      veil('Fetching the creatures', 0.05);
      var timeout = function (p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(r, ms); })]); };
      await timeout(D3.preload(models).catch(function () { }), 20000);
      if (closed) return;
      veil('Shaping the figures', 0.3);
      await timeout(D3.warm(models).catch(function () { }), 30000);
      if (closed) return;
      veil('Dressing the field', 0.7);
      try { buildDecor(); } catch (e) { console.warn('battle3d decor: ' + (e && e.message || e)); }
      try { buildObstacles(); } catch (e) { console.warn('battle3d obstacles: ' + (e && e.message || e)); }
      b.stacks.forEach(function (s) { if (s.alive) makeFig(s); });
      heroFig = [makeHero(0), makeHero(1)];
      var readies = figList().map(function (f) { return f.h.ready; }).concat(heroFig.filter(Boolean).map(function (h) { return h.h.ready; }));
      await timeout(Promise.all(readies), 25000);
      if (closed) return;
      models.forEach(portraitOf);
      faceEnemies(); figList().forEach(function (f) { f.yaw = f.yawT; f.h.object3D.rotation.y = f.yaw; });
      // compile every shader before the veil lifts, so the first blow does not stutter
      try { R.compile(scene, cam); } catch (e) { /* ignore */ }
      veil('', 1);
      veilEl.style.opacity = 0; veilEl.style.pointerEvents = 'none'; setTimeout(function () { veilEl.classList.add('dhb-hidden'); }, 450);
      phase = 'play'; setButtons();
      banner('To battle!', 1.2);
      await run();
    }
    async function run() {
      await playEvents(b.startEvents || []);
      var guard = 0;
      while (!b.over && !closed && guard++ < 6000) {
        var evs;
        if (isHumanTurn()) { skipping = false; evs = await humanTurn(); }
        else { await wait(0.3); if (closed) return; evs = B.aiAct(b); }
        if (closed) return;
        phase = 'play'; setButtons();
        await playEvents(evs);
      }
      if (closed) return;
      if (!b.over) { B.quick(b); }
      skipping = false;
      resultVal = B.result(b);
      activeId = null; orderEl.innerHTML = '';
      await wait(0.6);
      var hs = human[0] !== human[1] ? (human[0] ? 0 : 1) : -1;
      banner(hs >= 0 ? (resultVal.winner === hs ? 'Victory!' : 'Defeat') : sideName[resultVal.winner] + ' wins', 1.5);
      var wh = heroFig[resultVal.winner]; if (wh) { try { wh.h.play('cast'); } catch (e) { /* ignore */ } }
      await wait(1.0);
      if (opts.endScreen !== false) await showEnd(resultVal);
      if (closed) return;
      var r = resultVal;
      if (!opts.keepOpen) self.close(r); else self._resolve(r);
    }

    // ---------------------------------------------------------------- teardown
    self.close = function (val) {
      if (closed) return; closed = true;
      if (cur === self) cur = null;
      cancelAnimationFrame(raf); clearInterval(wd); clearInterval(sweepIv);
      var w = waits; waits = []; w.forEach(function (x) { x.res(); });
      var tw = tweens; tweens = []; tw.forEach(function (x) { x.res(); });
      if (inputRes) { var r = inputRes; inputRes = null; r([]); }
      removeEventListener('keydown', onKey);
      if (ro) ro.disconnect(); else removeEventListener('resize', resize);
      try {
        figList().forEach(function (f) { dropPlate(f); try { f.h.dispose(); } catch (e) { /* ignore */ } });
        heroFig.forEach(function (h) { if (h) try { h.h.dispose(); } catch (e) { /* ignore */ } });
        sceneryGroups.forEach(function (g) { try { D3.scenery.release(g); } catch (e) { /* ignore */ } });
        bursts.dispose(); L.dispose();
        ownedGeo.forEach(function (g) { g.dispose(); }); ownedMat.forEach(function (m) { m.dispose(); }); ownedTex.forEach(function (t) { t.dispose(); });
        R.dispose(); try { R.forceContextLoss(); } catch (e) { /* ignore */ }
      } catch (e) { console.warn('battle3d close: ' + (e && e.message || e)); }
      rootEl.remove();
      self._resolve(val !== undefined ? val : (b.over ? B.result(b) : null));
    };
    self.state = function () {
      var list = [];
      for (var k in figs) { var f = figs[k]; var nm = 0; f.h.object3D.traverse(function (m) { if (m.isMesh && m.visible) nm++; });
        list.push({ id: f.id, side: f.side, unit: f.key, hex: f.hex, x: f.x, z: f.z, count: f.count, alive: f.alive, scale: f.scale, height: f.height, ready: f.ready, meshes: nm, kit: f.h.kit, model: f.h.model, state: f.h.state }); }
      return { phase: phase, round: b.round, active: b.active, human: isHumanTurn(), over: b.over, figures: list, corpses: corpses.length, inFlight: inFlight, floats: floats.length, busy: busyTill > animT || tweens.length > 0,
        speed: speed, auto: auto, mode: mode, terrain: terrain, camera: { yaw: camYaw, pitch: camPitch, dist: baseDist * zoom, zoom: zoom }, pendingTap: pendingTap ? pendingTap.key : null,
        info: R.info ? { calls: R.info.render.calls, triangles: R.info.render.triangles, programs: R.info.programs ? R.info.programs.length : 0 } : null };
    };
    self.hexToScreen = function (hx) { var p = hexXZ(hx); return toScreen(p[0], 0, p[1]); };
    self.stackToScreen = function (id) { var f = figs[id]; if (!f) return null; return toScreen(f.x, Math.max(0.25, f.height * 0.45), f.z); };
    self.setView = function (yaw, pitch, z) { setView(yaw == null ? camYaw : yaw0 + yaw, pitch == null ? camPitch : pitch, z == null ? zoom : z); };
    self.battle = b;

    start().catch(function (e) { console.error('battle3d: ' + (e && e.stack || e)); self.close(null); });
  }

  root.DHBattleView = {
    open: open,
    close: function () { if (cur) cur.close(null); },
    isOpen: function () { return !!cur; },
    state: function () { return cur ? cur.state() : null; },
    hexToScreen: function (hx) { return cur ? cur.hexToScreen(hx) : null; },
    stackToScreen: function (id) { return cur ? cur.stackToScreen(id) : null; },
    setView: function (yaw, pitch, zoom) { if (cur) cur.setView(yaw, pitch, zoom); },
    LOOKS: LOOKS,
    hexXZ: hexXZ
  };
})(typeof window !== 'undefined' ? window : globalThis);
