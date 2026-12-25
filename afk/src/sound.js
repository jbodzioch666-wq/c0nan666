/* Depthcrawl AFK - sound (window.AFKSound). Real recordings only (afk/art/sound/, made by tools/afk-sound/); nothing is synthesised here.
   No rules, no THREE. scene3d.js says what is seen (a swing, a blow landing, a foe falling, a tool's stroke), main.js what the hero did
   (coins, gear, quests), ui.js holds the button and the sliders.

   play(name, {pan -1..1, gain, rate, delay s, peak s}) -> true when it was started. `peak`: the take's loudest moment falls that many
     seconds from now (a whoosh is loudest as the blade arrives). A take is never the same twice running; pitch and level vary a little.
   ambience({mode: fight|work|place, zone|trade|id}) -> the place's quiet beds, cross-faded over 1.5 s; null = none.
   foe(v) -> {fam, mat, gait, rate}: how a foe (view().foe or a zone's entry) sounds.
   swing / hit / voice / fall / step / work / special ...: what the scene calls, each choosing its sounds.
   music: a piece a mood (town, wilds, delve: MUSIC below), one at a time, with long silences; it follows ambience()'s place, slowly.
   set({on, master, fx, amb, music}) (0..1; kept in localStorage `depthcrawl-afk-sound`), get(), info() (for tests), skip(ms).
   Nothing exists before the first click or key: no AudioContext, no file loaded. A sound that is asked for while its file is still on
   its way is dropped, not played late. Hidden tab: the context is suspended. */
(function () {
  'use strict';
  /* FILES (written by tools/afk-sound/build.py) */
  var FILES = {
    b_birds: {b_birds: 1},
    b_birds2: {b_birds2: 1},
    b_camp: {b_camp: 1},
    b_crowd2: {b_crowd2: 1},
    b_deep: {b_deep: 1},
    b_desert: {b_desert: 1},
    b_draught: {b_draught: 1},
    b_drips: {b_drips: 1},
    b_fire: {b_fire: 1},
    b_forge: {b_forge: 1},
    b_frogs: {b_frogs: 1},
    b_gale: {b_gale: 1},
    b_hall: {b_hall: 1},
    b_leaves: {b_leaves: 1},
    b_mud: {b_mud: 1},
    b_night: {b_night: 1},
    b_rain: {b_rain: 1},
    b_sea: {b_sea: 1},
    b_snow: {b_snow: 1},
    b_stream: {b_stream: 1},
    b_surf: {b_surf: 1},
    b_vent: {b_vent: 1},
    f_bear: {f_bear_a: 5, f_bear_h: 3, f_bear_d: 2},
    f_bird: {f_bird_a: 5, f_bird_h: 3, f_bird_d: 2},
    f_boar: {f_boar_a: 4, f_boar_h: 2, f_boar_d: 2},
    f_brute: {f_brute_a: 7, f_brute_h: 5, f_brute_d: 2},
    f_cat: {f_cat_a: 7, f_cat_h: 4, f_cat_d: 3},
    f_demon: {f_demon_a: 6, f_demon_h: 3, f_demon_d: 2},
    f_dragon: {f_dragon_a: 5, f_dragon_h: 3, f_dragon_d: 2},
    f_elk: {f_elk_a: 4, f_elk_h: 2, f_elk_d: 2},
    f_ghost: {f_ghost_a: 3, f_ghost_h: 3, f_ghost_d: 2},
    f_goblin: {f_goblin_a: 6, f_goblin_h: 3, f_goblin_d: 2},
    f_insect: {f_insect_a: 4, f_insect_h: 4, f_insect_d: 2},
    f_iron: {f_iron_a: 4, f_iron_d: 2},
    f_jackal: {f_jackal_a: 5, f_jackal_h: 3, f_jackal_d: 2},
    f_man: {f_man_a: 7, f_man_h: 7, f_man_d: 3},
    f_ooze: {f_ooze_a: 6, f_ooze_h: 3},
    f_owl: {f_owl_a: 4, f_owl_h: 2, f_owl_d: 2},
    f_reptile: {f_reptile_a: 3, f_reptile_h: 3, f_reptile_d: 2},
    f_sea: {f_sea_a: 5, f_sea_h: 3, f_sea_d: 2},
    f_snake: {f_snake_a: 4, f_snake_h: 2, f_snake_d: 2},
    f_stone: {f_stone_a: 4, f_stone_h: 4, f_stone_d: 2},
    f_treant: {f_treant_a: 5, f_treant_h: 5, f_treant_d: 2},
    f_undead: {f_undead_a: 5, f_undead_h: 3, f_undead_d: 2},
    f_wolf: {f_wolf_a: 6, f_wolf_h: 4, f_wolf_d: 2},
    f_woman: {f_woman_a: 3, f_woman_h: 3, f_woman_d: 2},
    f_worm: {f_worm_a: 5, f_worm_h: 2, f_worm_d: 2},
    fight: {sw_blade: 6, sw_heavy: 5, sw_knife: 6, bow_draw: 4, bow_loose: 3, arrow_hit: 5, hit_flesh: 8, hit_metal: 7, hit_bone: 7, hit_stone: 6, hit_wood: 7, hit_slime: 7, crit: 6, block_wood: 6, block_steel: 7, fall: 5, step: 10, step_heavy: 5, step_snow: 5, step_stone: 6, step_water: 5, wings: 6, rare_call: 3},
    hero: {man_effort: 12, man_hurt: 5, man_death: 2, woman_effort: 3, woman_hurt: 3},
    m_delve: {m_delve: 1},
    m_town: {m_town: 1},
    m_wilds: {m_wilds: 1},
    magic: {cast_fire: 6, fire_hit: 4, fire_big: 3, cast_hex: 4, hex_hit: 5, smite: 3, heal: 3, ward: 2, slam: 2, judgement: 2},
    steps: {step_wood: 4},
    t_alchemy: {t_pour: 5, t_glass: 4, t_bubble: 4},
    t_cooking: {t_sizzle: 5},
    t_enchanting: {t_hum: 4},
    t_fishing: {t_cast: 4, t_reel: 4, t_plop: 5, t_splash: 4},
    t_herbalism: {t_sickle: 7},
    t_jewelcrafting: {t_jewel: 10, t_file: 3},
    t_leatherworking: {t_awl: 5, t_tap: 4},
    t_mining: {t_mine: 5, t_crumbs: 5},
    t_skinning: {t_skin: 8},
    t_smithing: {t_anvil: 6},
    t_tailoring: {t_needle: 6, t_shears: 4},
    t_woodcutting: {t_axe: 13, t_creak: 3},
    t_woodworking: {t_saw: 7},
    ui: {coins: 9, coins_big: 3, get_soft: 5, get_metal: 3, wear_cloth: 4, wear_leather: 3, wear_plate: 3, wear_blade: 2, eat: 6, drink: 4, level: 1, quest: 1, find: 1, tick: 3}
  };
  /* END FILES */
  var KEY = 'depthcrawl-afk-sound', XF = 1.5, VOICES = 16;
  var GROUP = {}, COUNT = {};
  Object.keys(FILES).forEach(function (g) { Object.keys(FILES[g]).forEach(function (n) { GROUP[n] = g; COUNT[n] = FILES[g][n]; }); });

  // how loud each sound plays (every clip in the files is evened to the same loudness), the least time between two of it (ms)
  var GAIN = {
    sw_blade: 0.23, sw_heavy: 0.26, sw_knife: 0.16, bow_draw: 0.13, bow_loose: 0.32, arrow_hit: 0.38,
    hit_flesh: 0.42, hit_metal: 0.36, hit_bone: 0.36, hit_stone: 0.36, hit_wood: 0.38, hit_slime: 0.38, crit: 0.46,
    block_wood: 0.4, block_steel: 0.3, fall: 0.4, step: 0.12, step_heavy: 0.2, step_snow: 0.12, step_stone: 0.12, step_wood: 0.1, step_water: 0.11, wings: 0.14, rare_call: 0.26,
    man_effort: 0.13, man_hurt: 0.18, man_death: 0.24, woman_effort: 0.1, woman_hurt: 0.14,
    cast_fire: 0.26, fire_hit: 0.36, fire_big: 0.46, cast_hex: 0.18, hex_hit: 0.2, smite: 0.26, heal: 0.11, ward: 0.15, slam: 0.36, judgement: 0.32,
    coins: 0.16, coins_big: 0.18, get_soft: 0.2, get_metal: 0.12, wear_cloth: 0.2, wear_leather: 0.22, wear_plate: 0.18, wear_blade: 0.13, eat: 0.17, drink: 0.2,
    level: 0.24, quest: 0.22, find: 0.13, tick: 0.05,
    t_mine: 0.42, t_crumbs: 0.12, t_axe: 0.36, t_creak: 0.13, t_sickle: 0.2, t_cast: 0.16, t_reel: 0.1, t_plop: 0.2, t_splash: 0.26, t_skin: 0.17, t_anvil: 0.32,
    t_saw: 0.17, t_awl: 0.15, t_tap: 0.14, t_needle: 0.14, t_shears: 0.13, t_pour: 0.17, t_glass: 0.1, t_bubble: 0.15, t_sizzle: 0.14, t_hum: 0.14, t_jewel: 0.11, t_file: 0.11
  };
  var GAP = { step: 160, step_heavy: 220, step_snow: 160, step_stone: 160, step_wood: 160, step_water: 160, wings: 420, coins: 180, heal: 1500, eat: 700, drink: 700, tick: 60, level: 1500, quest: 1500, find: 1500, hex_hit: 500, man_effort: 2600, woman_effort: 2600, man_hurt: 2400, woman_hurt: 2400, t_bubble: 1100, t_sizzle: 900, t_creak: 6000, t_hum: 1200, ward: 1500 };
  // the longest a file's own peak may be pulled forward, and how far pitch and level wander
  var WANDER = { level: 0, quest: 0, heal: 0.02, ward: 0.02, t_hum: 0.02, find: 0.02, smite: 0.02, judgement: 0.03 };

  // ---- places: [bed, level]; several at once, each a recording of its own length, so the whole never comes round the same
  var ZONE = {
    bramblewood: [['birds', 0.8], ['leaves', 0.45]], delvings: [['drips', 0.55], ['draught', 0.5]], fen: [['frogs', 0.55], ['mud', 0.4], ['night', 0.3]], barrows: [['draught', 0.8], ['deep', 0.25]],
    saltmarrow: [['surf', 0.9], ['gale', 0.2]], rustgut: [['drips', 0.4], ['vent', 0.35], ['deep', 0.3]], ashdune: [['desert', 0.9]], crownkeep: [['draught', 0.5], ['fire', 0.5]],
    rimefang: [['snow', 0.8], ['draught', 0.4]], drownchapel: [['sea', 0.35], ['drips', 0.6]], thornwild: [['leaves', 0.7], ['night', 0.35], ['birds2', 0.25]], necropolis: [['draught', 0.6], ['desert', 0.35]],
    wyrmspine: [['gale', 0.9]], undervault: [['deep', 0.55], ['drips', 0.5]], brinewrack: [['sea', 0.8], ['rain', 0.4], ['gale', 0.3]], cinderthrone: [['vent', 0.6], ['fire', 0.5], ['deep', 0.35]],
    frostcrown: [['snow', 0.75], ['gale', 0.4]], abyss: [['deep', 0.7], ['sea', 0.3]]
  };
  var TRADE = {
    mining: [['drips', 0.5], ['draught', 0.4]], woodcutting: [['birds2', 0.5], ['leaves', 0.5]], herbalism: [['birds', 0.7], ['leaves', 0.35]], fishing: [['stream', 0.4], ['frogs', 0.35]], skinning: [['leaves', 0.5], ['birds2', 0.35]],
    smithing: [['forge', 0.7]], woodworking: [['hall', 0.5]], leatherworking: [['hall', 0.35], ['fire', 0.3]], tailoring: [['fire', 0.4], ['hall', 0.35]], alchemy: [['fire', 0.45], ['hall', 0.35]],
    cooking: [['fire', 0.6], ['hall', 0.3]], enchanting: [['draught', 0.4], ['night', 0.25]], jewelcrafting: [['fire', 0.4], ['hall', 0.35]]
  };
  var PLACE = { house: [['fire', 0.55], ['hall', 0.35]], market: [['crowd2', 0.55], ['birds', 0.15]], guild: [['fire', 0.5], ['crowd2', 0.3]], warcamp: [['camp', 0.55], ['gale', 0.2], ['crowd2', 0.2]], hall: [['hall', 0.5], ['fire', 0.45], ['crowd2', 0.12]] };
  // ---- music: played by people, one piece a mood. In a delve the string quartet, in the open the lute tune, everywhere else the town's guitar.
  // hold: how long a new mood has to last before the music changes (pages are only leafed through); fade: out and in; rest: the silence after a piece
  var MUSIC = { hold: 8, first: 2.5, fade: 4, lap: 1.5, rest: [40, 120], level: 1.15, gain: { town: 1, wilds: 1, delve: 0.9 }, delves: 'delvings barrows rustgut crownkeep drownchapel necropolis undervault cinderthrone abyss'.split(' ') };
  // the loud moments the music steps back for: how far
  var DUCK = { crit: 0.7, slam: 0.6, judgement: 0.6, fire_big: 0.6, rare_call: 0.55, level: 0.4, quest: 0.4 };
  // what the ground is under a walker
  var GROUND = { delvings: 'stone', barrows: 'stone', rustgut: 'stone', crownkeep: 'stone', drownchapel: 'stone', necropolis: 'stone', undervault: 'stone', cinderthrone: 'stone', abyss: 'stone', fen: 'water', rimefang: 'snow', frostcrown: 'snow' };

  // ---- foes: name -> family of voice, what the body is made of, how it goes (the first line that fits)
  var FOES = [
    [/wraith|banshee/, 'ghost', 'ghost', 'none'], [/lich|wight|mummy|revenant|rot king/, 'undead', 'bone', 'step'], [/death knight/, 'undead', 'metal', 'step'],
    [/hydra/, 'snake', 'flesh', 'heavy'], [/apep/, 'snake', 'flesh', 'none'], [/snake|\basp\b/, 'snake', 'flesh', 'none'], [/wyrm|dragon turtle|dragon|avatar/, 'dragon', 'flesh', 'heavy'], [/wyvern|manticore/, 'dragon', 'flesh', 'wings'],
    [/hellhound|wolf/, 'wolf', 'flesh', 'step'], [/jackal|hyena/, 'jackal', 'flesh', 'step'], [/anubis/, 'jackal', 'stone', 'heavy'], [/panther|displacer|sphinx/, 'cat', 'flesh', 'step'],
    [/giant owl/, 'owl', 'flesh', 'wings'], [/owlbear|bear|yeti|mole/, 'bear', 'flesh', 'heavy'], [/boar/, 'boar', 'flesh', 'step'], [/elk/, 'elk', 'flesh', 'step'],
    [/spider|scorpion|scarab|crab/, 'insect', 'shell', 'skitter'], [/rust monster|umber hulk/, 'insect', 'shell', 'heavy'], [/remorhaz|worm/, 'worm', 'flesh', 'none'],
    [/crocodile/, 'reptile', 'flesh', 'heavy'], [/shark|octopus|plesiosaurus|kraken|tentacled|herald/, 'sea', 'slime', 'none'], [/merfolk|dagannoth/, 'reptile', 'flesh', 'step'],
    [/iron golem/, 'iron', 'metal', 'heavy'], [/golem|statue|ushabti|colossus|xorn|titan/, 'stone', 'stone', 'heavy'], [/treant/, 'treant', 'wood', 'heavy'], [/mimic/, 'bear', 'wood', 'heavy'], [/mound/, 'ooze', 'slime', 'heavy'], [/vine horror/, 'ooze', 'slime', 'none'],
    [/stone giant/, 'brute', 'stone', 'heavy'], [/ogre|troll|giant|bugbear/, 'brute', 'flesh', 'heavy'], [/kobold|goblin|gnoll|thrall/, 'goblin', 'flesh', 'step'],
    [/vrock/, 'bird', 'flesh', 'wings'], [/imp$/, 'goblin', 'flesh', 'wings'], [/succubus/, 'woman', 'flesh', 'wings'], [/hag|dryad/, 'woman', 'flesh', 'step'], [/demon|balor/, 'demon', 'flesh', 'heavy'],
    [/knight|guard|man-at-arms|warlord|captain|duergar/, 'man', 'metal', 'step'], [/pirate|bandit|duelist|cult|priest|prophet|zealot|initiate|jester/, 'man', 'flesh', 'step']
  ];
  var MAT = { flesh: 'hit_flesh', bone: 'hit_bone', metal: 'hit_metal', stone: 'hit_stone', wood: 'hit_wood', slime: 'hit_slime', shell: 'hit_bone', ghost: null };
  var foeMemo = {};
  function foe(v) {
    var n = String(v && (v.name || v.nm) || '').toLowerCase(), k = n + (v && v.elite ? 'E' : v && v.rare ? 'R' : ''), F = foeMemo[k];
    if (F) return F;
    F = { fam: 'brute', mat: 'flesh', gait: 'step', known: false };
    for (var i = 0; i < FOES.length; i++) if (FOES[i][0].test(n)) { F = { fam: FOES[i][1], mat: FOES[i][2], gait: FOES[i][3], known: true }; break; }
    // (bigger is deeper: the giants and what is an elite or a rare beast)
    F.rate = (v && v.rare ? 0.84 : v && v.elite ? 0.9 : 1) * (/dire|giant|king|colossus|titan|alpha|ancient|kraken/.test(n) ? 0.92 : 1) * (/kobold|imp$/.test(n) ? 1.2 : 1);
    return (foeMemo[k] = F);
  }

  // ---- settings ------------------------------------------------------------------------------------
  var DEF = { on: true, master: 0.75, fx: 0.8, amb: 0.7, music: 0.6 }, st = Object.assign({}, DEF);
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) for (var q in DEF) if (typeof sv[q] === typeof DEF[q]) st[q] = q === 'on' ? sv[q] : Math.max(0, Math.min(1, sv[q])); } catch (e) { /* the defaults */ }
  function curve(v) { return v * v; }   // (a slider's middle sounds about half as loud)

  // ---- the graph ------------------------------------------------------------------------------------
  var C = null, B = null, live = [], bed = {}, want = null, wantKey = '', skipTo = 0, lastAt = {}, lastTake = {}, burst = [];
  var stat = { started: 0, counts: {}, log: [], dropped: {}, errors: [], decoded: 0, clip: 0 };
  function now() { return performance.now(); }
  function drop(why) { stat.dropped[why] = (stat.dropped[why] || 0) + 1; return false; }
  function start() {
    if (C) { if (C.state === 'suspended' && !document.hidden && st.on) C.resume().catch(function () {}); return; }
    var K = window.AudioContext || window.webkitAudioContext; if (!K || !st.on) return;
    try { C = new K({ latencyHint: 'interactive' }); } catch (e) { stat.errors.push('context: ' + e.message); C = null; return; }
    B = { fx: C.createGain(), amb: C.createGain(), music: C.createGain(), duck: C.createGain(), comp: C.createDynamicsCompressor(), out: C.createGain() };
    var c = B.comp; c.threshold.value = -14; c.knee.value = 10; c.ratio.value = 10; c.attack.value = 0.002; c.release.value = 0.16;
    B.fx.connect(c); B.amb.connect(c); B.music.connect(B.duck); B.duck.connect(c); c.connect(B.out); B.out.connect(C.destination);
    levels(0);
    if (C.state === 'suspended') C.resume().catch(function () {});
    load('ui'); load('fight'); load('hero');
    if (want) { var w = want; want = null; wantKey = ''; ambience(w); }
    mu.since = C.currentTime; setInterval(music, 400);
  }
  function levels(t) {
    if (!C) return;
    var at = C.currentTime, k = t == null ? 0.05 : t;
    [[B.fx, curve(st.fx) * 2], [B.amb, curve(st.amb) * 1.05], [B.music, curve(st.music) * MUSIC.level], [B.out, st.on ? curve(st.master) * 1.6 : 0]].forEach(function (p) { p[0].gain.cancelScheduledValues(at); if (k) p[0].gain.setTargetAtTime(p[1], at, k); else p[0].gain.value = p[1]; });
  }
  // a real gesture opens it; then the listeners go
  var GEST = ['mousedown', 'click', 'keydown', 'touchend'];
  function gesture() { start(); if (C) C.onstatechange = function () { if (C.state === 'running') GEST.forEach(function (g) { window.removeEventListener(g, gesture, true); }); }; }
  GEST.forEach(function (g) { window.addEventListener(g, gesture, true); });
  document.addEventListener('visibilitychange', function () {
    if (!C) return;
    if (document.hidden) { stopAll(); C.suspend().catch(function () {}); } else { skip(400); if (st.on) C.resume().catch(function () {}); }
  });
  function set(o) {
    var was = st.on;
    for (var k in DEF) if (o[k] != null) st[k] = k === 'on' ? !!o[k] : Math.max(0, Math.min(1, +o[k] || 0));
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ }
    if (st.on && !was) { start(); if (C && want) { var w = want; want = null; wantKey = ''; ambience(w); } }
    levels();
    // (off: the beds stop and the card is let go once the fade is through)
    if (!st.on && was && C) setTimeout(function () { if (!st.on && C) { stopAll(); for (var b in bed) endBed(b, 0); C.suspend().catch(function () {}); } }, 350);
    return get();
  }
  function get() { return { on: st.on, master: st.master, fx: st.fx, amb: st.amb, music: st.music }; }

  // ---- files: a script a group, its takes decoded one after another ---------------------------------------
  var BASE = (function () { var s = document.currentScript && document.currentScript.src || ''; return s ? s.replace(/src\/sound\.js.*$/, '') + 'art/sound/' : 'art/sound/'; })();
  var groups = {};   // name -> {state: loading|ready|missing, used, bufs: {slot: [{b, peak}]}, loop: {slot: [a, b]}}
  function bytes(s) { var b = atob(s), n = b.length, a = new Uint8Array(n); for (var i = 0; i < n; i++) a[i] = b.charCodeAt(i); return a.buffer; }
  // (a piece of music is a megabyte of text: unpacked a bit at a time, so no frame waits for it)
  function raw(s, f) {
    if (s.length < 300000) return f(bytes(s));
    var a = new Uint8Array(Math.floor(s.length / 4) * 3), i = 0, n = 0;
    (function more() { if (i >= s.length) return f(a.buffer.slice(0, n)); var p = new Uint8Array(bytes(s.slice(i, i += 120000))); a.set(p, n); n += p.length; setTimeout(more, 0); })();
  }
  function peakOf(b) {   // the middle of the loudest 40 ms
    var d = b.getChannelData(0), h = Math.round(b.sampleRate * 0.01), m = 0, at = 0, e = [], i, j;
    for (i = 0; i + h <= d.length; i += h) { var s = 0; for (j = i; j < i + h; j += 4) s += d[j] * d[j]; e.push(s); }
    for (i = 0; i < e.length; i++) { var w = e[i] + (e[i + 1] || 0) + (e[i + 2] || 0) + (e[i + 3] || 0); if (w > m) { m = w; at = i; } }
    return at * 0.01;
  }
  function load(g) {
    if (!FILES[g]) return null;
    var G = groups[g]; if (G) { G.used = now(); return G; }
    if (!C) return null;
    G = groups[g] = { state: 'loading', used: now(), bufs: {}, loop: {} };
    var s = document.createElement('script'); s.src = BASE + g + '.js'; s.async = true;
    s.onload = function () {
      s.remove(); var A = window.AFKArt && window.AFKArt['sound_' + g]; if (!A) { G.state = 'missing'; return; }
      delete window.AFKArt['sound_' + g];   // (the text is not kept beside the decoded sound)
      var L = []; Object.keys(A).forEach(function (n) { G.bufs[n] = []; if (A[n].loop) G.loop[n] = A[n].loop; A[n].t.forEach(function (x, i) { L.push([n, i, x]); }); });
      // (first takes first, so every sound of the group is there soon)
      L.sort(function (a, b) { return a[1] - b[1]; });
      (function next() {
        var J = L.shift(); if (!J) { G.state = 'ready'; return; }
        raw(J[2], function (B0) { C.decodeAudioData(B0).then(function (b) { stat.decoded++; G.bufs[J[0]].push({ i: J[1], b: b, peak: G.loop[J[0]] || g.slice(0, 2) === 'm_' ? 0 : peakOf(b) }); if (G.loop[J[0]]) beds(); next(); }, function (e) { stat.errors.push(J[0] + '.' + J[1] + ': ' + (e && e.message)); next(); }); });
      })();
    };
    s.onerror = function () { s.remove(); G.state = 'missing'; stat.errors.push('no file ' + g); };
    document.head.appendChild(s);
    sweep();
    return G;
  }
  // voices and beds nobody has asked for in five minutes give their memory back
  function sweep() { var t = now(); for (var g in groups) if (groups[g].state === 'ready' && t - groups[g].used > 300000 && !(g.slice(0, 2) === 'b_' && bed[g])) delete groups[g]; }

  // ---- one sound ------------------------------------------------------------------------------------------
  function skip(ms) { skipTo = Math.max(skipTo, now() + (ms || 250)); }
  function play(name, o) {
    o = o || {};
    var g = GROUP[name]; if (!g) { stat.errors.push('no sound ' + name); return false; }
    if (!C || !st.on || C.state !== 'running' || document.hidden) return drop('quiet');
    var t = now(); if (t < skipTo) return drop('skip');
    var G = load(g), L = G && G.bufs[name]; if (!L || !L.length) return drop('loading');
    var key = o.key || name, gap = o.gap != null ? o.gap : GAP[name] || 55;
    if (lastAt[key] != null && t - lastAt[key] < gap) return drop('gap');
    // (a pile of events in one frame is not a pile of noise: at most six new sounds in a tenth of a second)
    while (burst.length && t - burst[0] > 100) burst.shift();
    if (burst.length >= 6) return drop('burst');
    if (live.length >= VOICES) { end(live[0], 0.03); live.shift(); }   // (the oldest gives way)
    burst.push(t); lastAt[key] = t;
    var i = Math.floor(Math.random() * L.length); if (L.length > 1 && L[i].i === lastTake[name]) i = (i + 1 + Math.floor(Math.random() * (L.length - 1))) % L.length;
    var X = L[i]; lastTake[name] = X.i;
    var w = WANDER[name] != null ? WANDER[name] : 0.06, rate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * w), v = (GAIN[name] || (name.slice(0, 2) === 'f_' ? 0.22 : 0.3)) * (o.gain || 1) * (1 - Math.random() * 0.22);
    var s = C.createBufferSource(), a = C.createGain(); s.buffer = X.b; s.playbackRate.value = rate; a.gain.value = v;
    var pan = Math.max(-0.8, Math.min(0.8, o.pan || 0)), P = C.createStereoPanner ? C.createStereoPanner() : null;
    s.connect(a); if (P) { P.pan.value = pan; a.connect(P); P.connect(B.fx); } else a.connect(B.fx);
    var at = C.currentTime + (o.delay || 0), off = 0;
    if (o.peak != null) { var lead = o.peak - X.peak / rate; if (lead >= 0) at += lead; else { off = -lead * rate; a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(v, at + 0.012); } }
    s.start(at, off);
    var V = { s: s, a: a, name: name }; live.push(V);
    s.onended = function () { var k = live.indexOf(V); if (k >= 0) live.splice(k, 1); a.disconnect(); if (P) P.disconnect(); };
    if (DUCK[name]) duck(DUCK[name], at);
    stat.started++; stat.counts[name] = (stat.counts[name] || 0) + 1;
    stat.log.push({ name: name, take: X.i, t: +t.toFixed(1), at: +(t + (at - C.currentTime) * 1000).toFixed(1), peak: +(t + (at - C.currentTime + (X.peak - off) / rate) * 1000).toFixed(1), pan: +pan.toFixed(2), gain: +v.toFixed(3), rate: +rate.toFixed(3) });
    if (stat.log.length > 400) stat.log.splice(0, 100);
    return true;
  }
  function end(V, t) { try { V.a.gain.setTargetAtTime(0, C.currentTime, t / 3 || 0.005); V.s.stop(C.currentTime + t + 0.01); } catch (e) { /* over already */ } }
  function stopAll() { live.slice().forEach(function (V) { end(V, 0.02); }); }

  // ---- beds: each played twice at different places of its loop, one to the left and one to the right, so a mono recording stands wide
  // (worked in the hero's own house: the trade's own sounds over the house's bed; the garden is out of doors)
  function bedList(c) { return !c ? [] : (c.mode === 'place' && c.trade === 'herbalism' ? TRADE.herbalism : c.mode === 'fight' ? ZONE[c.zone] : c.mode === 'place' ? PLACE[c.id] : TRADE[c.trade]) || []; }
  function ambience(c) {
    var k = c ? c.mode + ':' + (c.zone || (c.id ? c.id + ':' : '') + (c.trade || '')) : ''; if (k === wantKey) return;
    want = c ? { mode: c.mode, zone: c.zone, trade: c.trade, id: c.id } : null; wantKey = k;
    if (!C || !st.on) return;
    bedList(want).forEach(function (b) { load('b_' + b[0]); });
    // the place's own sounds, before they are needed
    if (c && c.trade) load('t_' + c.trade);
    beds();
  }
  function beds() {
    var L = {}; if (st.on) bedList(want).forEach(function (b) { L['b_' + b[0]] = b[1]; });
    for (var n in bed) if (L[n] == null) endBed(n, XF);
    for (n in L) {
      var G = groups[n], X = G && G.bufs[n] && G.bufs[n][0]; if (!X) continue;
      G.used = now();
      var W = bed[n], at = C.currentTime;
      if (!W) {
        W = bed[n] = { g: C.createGain(), s: [] }; W.g.gain.value = 0; W.g.connect(B.amb);
        var lp = G.loop[n], len = lp[1] - lp[0], from = Math.random() * len;
        [-0.65, 0.65].forEach(function (p, i) {
          var s = C.createBufferSource(); s.buffer = X.b; s.loop = true; s.loopStart = lp[0]; s.loopEnd = lp[1];
          if (C.createStereoPanner) { var P = C.createStereoPanner(); P.pan.value = p; s.connect(P); P.connect(W.g); } else s.connect(W.g);
          s.start(at, lp[0] + (from + i * len * 0.44) % len); W.s.push(s);
        });
      }
      if (W.to !== L[n]) { W.to = L[n]; W.g.gain.cancelScheduledValues(at); W.g.gain.setTargetAtTime(L[n], at, XF / 3); }
    }
  }
  function endBed(n, t) {
    var W = bed[n]; if (!W) return; delete bed[n];
    try { W.g.gain.cancelScheduledValues(C.currentTime); W.g.gain.setTargetAtTime(0, C.currentTime, t / 3 || 0.01); W.s.forEach(function (s) { s.stop(C.currentTime + t * 1.6 + 0.05); }); W.s[0].onended = function () { W.g.disconnect(); }; } catch (e) { /* over */ }
  }

  // ---- the music ---------------------------------------------------------------------------------------------
  // All times are the audio clock's: it stands still while the tab is hidden or the sound is off, and a piece goes on where it was.
  // mood: what is played or silent now; want / since: what the shown place asks for, and since when; at: how far each mood's piece has come;
  // rest: when each may begin again; V: the playing piece {g, s, from, t0, end}
  var mu = { mood: null, want: null, since: 0, at: {}, rest: {}, V: null, out: 0, log: [] };
  function moodOf(c) { return !c ? null : c.mode === 'fight' ? (MUSIC.delves.indexOf(c.zone) >= 0 ? 'delve' : 'wilds') : 'town'; }
  function ramp(p, to, t0, t1) { var v = p.value; p.cancelScheduledValues(0); p.setValueAtTime(v, C.currentTime); if (t0 > C.currentTime) p.setValueAtTime(v, t0); p.linearRampToValueAtTime(to, t1); }
  function duck(to, at) { var p = B.duck.gain, v = p.value; p.cancelScheduledValues(0); p.setValueAtTime(v, C.currentTime); p.setTargetAtTime(to, at, 0.03); p.setTargetAtTime(1, at + 0.25, 0.5); }
  function musicOut() {   // the playing piece fades away; its place is kept
    var V = mu.V, t = C.currentTime; if (!V) return; mu.V = null;
    mu.at[V.mood] = V.from + Math.max(0, t - V.t0); if (V.end - t < 12) { mu.at[V.mood] = 0; mu.rest[V.mood] = t + rest(); }
    ramp(V.g.gain, 0, t, t + MUSIC.fade); mu.out++; V.s.onended = function () { mu.out--; V.g.disconnect(); };
    try { V.s.stop(t + MUSIC.fade + 0.05); } catch (e) { /* over */ }
  }
  function rest() { return MUSIC.rest[0] + Math.random() * (MUSIC.rest[1] - MUSIC.rest[0]); }
  function music() {
    if (!C || !st.on || C.state !== 'running' || document.hidden) return;
    var t = C.currentTime, w = moodOf(want), V = mu.V;
    if (w !== mu.want) { mu.want = w; mu.since = t; }
    if (V && t >= V.end) { mu.at[V.mood] = 0; mu.rest[V.mood] = t + rest(); mu.V = V = null; }
    if (w !== mu.mood && t - mu.since >= (mu.mood ? MUSIC.hold : MUSIC.first)) { musicOut(); V = null; mu.mood = w; }
    if (!st.music) { if (V) musicOut(); return; }   // (the slider at nothing: no file is fetched for it either)
    for (var g in groups) if (g.slice(0, 2) === 'm_') { if (g === 'm_' + mu.mood) groups[g].used = now(); else if (groups[g].state === 'ready' && now() - groups[g].used > 90000) delete groups[g]; }   // (a minute of music is 11 MB)
    if (V || !mu.mood || t < (mu.rest[mu.mood] || 0)) return;
    var n = 'm_' + mu.mood, G = load(n), X = G && G.bufs[n] && G.bufs[n][0]; if (!X) return;
    var from = mu.at[mu.mood] || 0, t0 = t + (mu.out ? MUSIC.lap : 0.05), k = MUSIC.gain[mu.mood];
    V = { mood: mu.mood, g: C.createGain(), s: C.createBufferSource(), from: from, t0: t0, end: t0 + X.b.duration - from };
    V.s.buffer = X.b; V.s.connect(V.g); V.g.connect(B.music); V.g.gain.value = 0; V.g.gain.setValueAtTime(0, t0);
    V.g.gain.linearRampToValueAtTime(k, t0 + (from ? MUSIC.fade : 0.6));   // (a piece's own beginning is not faded)
    V.s.start(t0, from); V.s.onended = function () { V.g.disconnect(); };
    mu.V = V; mu.log.push({ mood: V.mood, from: +from.toFixed(2), t: +t0.toFixed(2) }); if (mu.log.length > 50) mu.log.shift();
  }

  // ---- what the scene calls --------------------------------------------------------------------------------
  // the class's weapon: its whoosh, its pitch, how heavy it lands, what the hero's own body answers with when hit, the voice
  var HERO = {
    warden: { sw: 'sw_blade', heavy: 1, body: 'metal' }, vow: { sw: 'sw_heavy', heavy: 1.25, body: 'metal' }, lantern: { sw: 'sw_heavy', r: 1.1, heavy: 1.1, body: 'metal' }, reaver: { sw: 'sw_heavy', r: 0.92, heavy: 1.3 },
    purse: { sw: 'sw_knife', heavy: 0.8 }, stalker: { sw: 'sw_knife', heavy: 0.9, voice: 'woman' }, pyro: { sw: 'sw_heavy', r: 1.15, heavy: 0.9 }, hex: { sw: 'sw_knife', r: 0.9, heavy: 0.85 }
  };
  function H(cls) { return HERO[cls] || HERO.warden; }
  function chance(p) { return Math.random() < p; }
  var PETF = { wolf: 'wolf', hawk: 'bird', panther: 'cat', bear: 'bear', spirit: 'ghost' };
  var API = {
    play: play, ambience: ambience, foe: foe, set: set, get: get, skip: skip,
    // the hero's weapon swung; it lands in d seconds
    swing: function (cls, d, pan, off) {
      var h = H(cls); play(off ? 'sw_knife' : h.sw, { pan: pan, peak: Math.max(0.03, d - 0.05), rate: h.r, gain: off ? 0.7 : 1 });
      if (!off && chance(0.22)) play(h.voice === 'woman' ? 'woman_effort' : 'man_effort', { pan: pan, peak: Math.max(0.03, d - 0.02), rate: cls === 'reaver' ? 0.88 : cls === 'pyro' || cls === 'purse' ? 1.08 : cls === 'lantern' ? 0.82 : 1 });
    },
    bow: function (rel, pan) { play('bow_draw', { pan: pan, peak: Math.max(0.02, rel - 0.18) }); play('bow_loose', { pan: pan, delay: Math.max(0, rel - 0.01) }); },
    cast: function (hex, d, big, pan, rel) { play(hex ? 'cast_hex' : 'cast_fire', { pan: pan, peak: rel != null ? Math.max(0.05, rel) : Math.max(0.05, d * 0.5), rate: big ? 0.88 : 1, gain: big ? 1.2 : 1 }); },
    foeSwing: function (v, d, pan) {
      var F = foe(v), a = 'f_' + F.fam + '_a'; load('f_' + F.fam);
      if (F.mat !== 'ghost') play(F.fam === 'man' || F.fam === 'goblin' ? 'sw_blade' : F.gait === 'heavy' ? 'sw_heavy' : 'sw_knife', { pan: pan, peak: Math.max(0.03, d - 0.05), gain: 0.75, rate: F.rate });
      if (chance(v.elite || v.rare ? 0.45 : 0.32)) play(a, { pan: pan, peak: Math.max(0.05, d - 0.08), rate: F.rate, key: 'fv', gap: 2200 });
    },
    // a blow arrives. e: the rules' event; how: strike | shot | cast | hex | pet | spirit | breath; v: the foe; h: {cls, shield tier}
    hit: function (e, how, v, h, pan) {
      if (e.type === 'miss') return;
      var big = e.type === 'crit', F = foe(v), c = H(h.cls);
      if (e.target === 'foe') {
        var m = MAT[F.mat], r = F.mat === 'shell' ? 1.15 : 1;
        if (how === 'cast' || how === 'breath') play('fire_hit', { pan: pan, gain: big ? 1.25 : how === 'breath' ? 1.1 : 0.95, rate: big ? 0.9 : 1 });
        else if (how === 'hex' || how === 'spirit') play('hex_hit', { pan: pan, gain: how === 'spirit' ? 0.6 : 1, rate: big ? 0.85 : 1 });
        else {
          if (how === 'shot') play(F.mat === 'flesh' || F.mat === 'slime' || F.mat === 'ghost' ? 'arrow_hit' : m, { pan: pan, gain: F.mat === 'ghost' ? 0.4 : 1, rate: 1.05 });
          else if (m) play(m, { pan: pan, rate: r / Math.sqrt(c.heavy), gain: how === 'pet' ? 0.6 : 0.75 + 0.25 * c.heavy, key: how === 'pet' ? 'phit' : m });
          else play('sw_heavy', { pan: pan, gain: 0.7, rate: 0.75 });   // (a ghost: only cold air)
          if (big && how !== 'pet') play('crit', { pan: pan, rate: 1 / Math.sqrt(c.heavy), delay: 0.012 });
        }
        if (how === 'pet' && chance(0.3) && h.pet && PETF[h.pet]) play('f_' + PETF[h.pet] + '_a', { pan: pan - 0.35, gain: 0.45, rate: h.pet === 'hawk' ? 1.1 : 1, key: 'petv', gap: 2500 });
        if (chance(big ? 0.45 : 0.2)) voice(v, 'h', pan);
      } else {
        if (e.type === 'block') play(h.shield > 3 ? 'block_steel' : 'block_wood', { pan: pan });
        else {
          play(c.body === 'metal' && h.chest ? 'hit_metal' : 'hit_flesh', { pan: pan, gain: 0.62, key: 'hhit' });
          if (chance(big ? 0.5 : 0.13)) play(c.voice === 'woman' ? 'woman_hurt' : 'man_hurt', { pan: pan, rate: h.cls === 'reaver' ? 0.88 : h.cls === 'lantern' ? 0.82 : 1 });
        }
      }
    },
    voice: voice,
    foeDeath: function (v, pan) {
      var F = foe(v); live.forEach(function (V) { if (V.name === 'f_' + F.fam + '_h') end(V, 0.05); });   // (its last cry in place of the hurt one)
      voice(v, 'd', pan); if (F.mat !== 'ghost') { play('fall', { pan: pan, delay: 0.55, rate: F.gait === 'heavy' ? 0.82 : 1, gain: F.gait === 'heavy' ? 1.15 : 0.9 }); if (F.mat === 'metal') play('hit_metal', { pan: pan, delay: 0.58, gain: 0.5, rate: 0.8 }); } },
    heroDeath: function (cls, pan) { if (H(cls).voice === 'woman') play('woman_hurt', { pan: pan, rate: 0.9 }); else play('man_death', { pan: pan, rate: cls === 'reaver' ? 0.88 : 1 }); play('fall', { pan: pan, delay: 0.6 }); },
    rareCall: function (pan) { play('rare_call', { pan: pan, rate: 0.85 }); },
    // the foe comes in: one footfall (or a beat of wings). The scene calls it as each foot comes down (foot: {k how loud, h the figure's height}), or at the pace gait() gives for what has no feet of its own (foe3d.js feet)
    gait: function (v) { var F = foe(v); load('f_' + F.fam); return F.gait === 'none' ? 0 : F.gait === 'heavy' ? 0.52 : F.gait === 'wings' ? 0.6 : F.gait === 'skitter' ? 0.2 : 0.36; },
    step: function (v, zone, pan, foot) {
      var F = foe(v), g = GROUND[zone];
      var k = foot ? foot.k : 1, gap = foot ? 45 : undefined, w = F.gait; if (w === 'none') return; if (foot && w === 'wings') w = foot.h > 0.9 ? 'heavy' : 'step'; else if (foot && w === 'heavy' && foot.h < 0.35) w = 'step';   // (a winged one on its feet; the crocodile's short legs)
      if (w === 'wings') play('wings', { pan: pan }); else if (w === 'heavy') play('step_heavy', { pan: pan, rate: F.rate, gain: k, gap: gap }); else play(g ? 'step_' + g : 'step', { pan: pan, gain: (w === 'skitter' ? 0.5 : 0.9) * k, rate: w === 'skitter' ? 1.3 : F.rate, gap: gap });
    },
    // the hero's own heel as he walks about a place (walk3d.js), quiet: floor wood | stone | dirt, k how hard (0 .. 1), size of the figure (1 a man)
    foot: function (floor, k, pan, size) { play(floor === 'stone' ? 'step_stone' : floor === 'dirt' ? 'step' : 'step_wood', { pan: pan, gain: 0.35 + 0.3 * Math.min(1, k || 0), rate: 1 + 0.3 * (1 - (size || 1)), key: 'foot', gap: 160 }); },
    special: function (n, pan, d) {
      if (n === 'Shield Slam') play('slam', { pan: pan, delay: d });
      else if (n === 'Judgement') play('judgement', { pan: pan, delay: d });
      else if (n === 'Sundering Blow') { play('slam', { pan: pan, delay: d, rate: 0.86 }); play('hit_metal', { pan: pan, delay: d + 0.03, rate: 0.72, gain: 0.8 }); }
      else if (n === 'Smite') play('smite', { pan: pan, delay: d });
      else if (n === 'Cinderfall') play('fire_big', { pan: pan, delay: d });
      else if (n === 'Dragon Breath') play('cast_fire', { pan: pan, rate: 0.85, gain: 1.2 });
      else if (n === 'Aegis') play('ward', { pan: pan });
    },
    heal: function (pan) { play('heal', { pan: pan }); },
    // a stroke of the hero's work (work3d.js impact: it can come twice some 11 ms apart, heard once)
    work: function (tr, last, pan) {
      var t = now(); if (t - (lastAt.work || 0) < 90) return; lastAt.work = t;
      var o = function (g, r, d, gap) { return { pan: pan, gain: g || 1, rate: r || 1, delay: d || 0, gap: gap || 110 }; };
      if (tr === 'mining') { play('t_mine', o(last ? 1.1 : 1)); if (last || chance(0.3)) play('t_crumbs', o(1, 1, 0.14, 700)); }
      else if (tr === 'woodcutting') { play('t_axe', o(last ? 1.1 : 1)); if (last && chance(0.18)) play('t_creak', { pan: pan, delay: 0.35 }); }
      else if (tr === 'herbalism') play('t_sickle', o());
      else if (tr === 'fishing') { play('t_splash', o()); play('t_reel', o(1, 1, 0.18)); }
      else if (tr === 'skinning') play('t_skin', o());
      else if (tr === 'smithing') play('t_anvil', o(last ? 1.1 : 0.9));
      else if (tr === 'woodworking') play('t_saw', o(1, 1, 0, 260));
      else if (tr === 'leatherworking') play(last ? 't_tap' : 't_awl', o(1, last ? 0.8 : 1));
      else if (tr === 'tailoring') play(last && chance(0.35) ? 't_shears' : 't_needle', o());
      else if (tr === 'alchemy') { if (last) play('t_pour', o()); else if (chance(0.45)) play('t_glass', o()); else play('t_bubble', o()); }
      else if (tr === 'cooking') play('t_sizzle', o(last ? 1.1 : 0.9));
      else if (tr === 'enchanting') play('t_hum', o());
      else if (tr === 'jewelcrafting') { if (last && chance(0.5)) play('t_file', o()); else play('t_jewel', o()); }
    },
    fishCast: function (pan) { play('t_cast', { pan: pan }); },
    fishLand: function (pan) { play('t_plop', { pan: pan }); },
    // what the hero did on the page: coins, gear put on or off (main.js act() compares before and after)
    before: function (S) { var g = {}; for (var k in S.gear) g[k] = S.gear[k] && S.gear[k].id; return { coins: S.coins != null ? S.coins : S.hero.coins, gear: g }; },
    after: function (b, S) {
      var a = API.before(S), k, on = null; for (k in a.gear) if (a.gear[k] && a.gear[k] !== b.gear[k]) { on = k; if (k === 'weapon' || k === 'chest') break; }
      if (on) API.wear(S.gear[on]); else for (k in b.gear) if (b.gear[k] && !a.gear[k]) { play('wear_leather', { gain: 0.7 }); return; }
      if (a.coins !== b.coins) play(a.coins - b.coins > 40 * (2 + 1.5 * S.hero.lvl) ? 'coins_big' : 'coins');
    },
    wear: function (it) { var s = it.slot || ''; play(/ring|neck/.test(s) ? 'get_metal' : s === 'weapon' ? (/bow|staff|wand/.test(it.base) ? 'wear_leather' : 'wear_blade') : s === 'offhand' ? 'wear_leather' : it.fam === 'metal' ? 'wear_plate' : it.fam === 'cloth' ? 'wear_cloth' : 'wear_leather'); },
    // news of the rules that no figure shows
    events: function (E) {
      for (var i = 0; i < E.length; i++) {
        var t = E[i].type;
        if (t === 'questDone' || t === 'questlineDone' || t === 'warEnd' || (t === 'realmFirst' && E[i].you)) play('quest');
        else if (t === 'achievement' || t === 'dailyAll') play('find', { gain: 0.8 });
        else if (t === 'marketSale' || t === 'marketGearSold' || t === 'orderDone' || t === 'dailyDone') play('coins');
      }
    },
    names: function () { return Object.keys(GROUP); },
    groups: function () { return Object.keys(FILES); },
    load: load,
    tables: { ZONE: ZONE, TRADE: TRADE, PLACE: PLACE, MAT: MAT, PETF: PETF, HERO: HERO, GAIN: GAIN, MUSIC: MUSIC },
    // (tests, recordings: the last node before the speakers)
    musicTo: function (s) { var V = mu.V; if (V) { musicOut(); mu.rest[V.mood] = 0; mu.at[V.mood] = s; } return !!V; },   // (the piece from second s on)
    get ctx() { return C; }, get musicBus() { return B && B.duck; }, get out() { return B && B.out; }, get decoded() { return groups; },
    info: function () {
      var gs = {}; for (var g in groups) gs[g] = groups[g].state;
      return { on: st.on, set: get(), state: C ? C.state : 'none', started: stat.started, counts: Object.assign({}, stat.counts), log: stat.log.slice(), dropped: Object.assign({}, stat.dropped), errors: stat.errors.slice(), decoded: stat.decoded, voices: live.length, place: wantKey, beds: Object.keys(bed), groups: gs,
        music: { mood: mu.mood, want: mu.want, playing: mu.V && mu.V.mood, at: mu.V ? mu.V.from + Math.max(0, C.currentTime - mu.V.t0) : 0, fading: mu.out, rest: C && mu.mood ? Math.max(0, (mu.rest[mu.mood] || 0) - C.currentTime) : 0, log: mu.log.slice() } };
    }
  };
  function voice(v, k, pan) {
    var F = foe(v), n = 'f_' + F.fam + '_' + k; load('f_' + F.fam);
    if (!GROUP[n]) { if (k === 'h') return false; n = 'f_' + F.fam + '_a'; }
    return play(n, { pan: pan, rate: F.rate * (GROUP['f_' + F.fam + '_' + k] ? 1 : 0.75), key: k === 'd' ? 'fd' : 'fv', gap: k === 'd' ? 300 : 1300, gain: k === 'd' ? 1.1 : k === 'h' ? 0.8 : 1 });
  }
  window.AFKSound = API;
})();
