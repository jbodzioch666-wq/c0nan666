/* ==========================================================================
 * DEPTHCRAWL AFK - body3d.js  (realistic hero bodies on the DC3D rig; THREE and DC3D only, no rules)
 * ==========================================================================
 * One classic script, one global: AFKBody. scene3d.js makes one driver and calls it for each hero figure.
 *
 *   AFKBody.BODIES         the class designs by class: { cls, people, key, h?, bare?, set { helm, cape, weapon, shield, offhand, bow, quiver, book, censer, fit?, pose? } } - each
 *                          class's own body in its own race; `bare` the body worn when that class has no chest on; `set` its gear art
 *                          (worn by that class on any body; `fit` its own sizes over FIT, in metres of the design body: `h` its height,
 *                          1.75 unless given, so a set keeps its size against the body it was made for)
 *   AFKBody.WORK           the work-clothes body by race: every hero of that race at work, and in fights a hero of that race whose
 *                          class's design is another race's (wearing the class's set)
 *   AFKBody.pick(spec, work) -> key | null   which body a hero {cls, people, gear} wears (work: at a trade): the class's design when
 *                          the race is its race, else the race's work body, else none (DC3D's figure)
 *   AFKBody.gearSet(spec, work) -> set | null   the gear art that body wears: the class's set in fights, none at work
 *   AFKBody.design(cls) -> BODIES entry | null   the class's own design (the new-game class rows show it in its race)
 *   AFKBody.create({ T, onChange }) -> driver
 *     .want(key)             start loading a body's file (art/heroes/<key>.js) and its set's gear ahead of need
 *     .set(fig, key, o)      the body this figure should wear (null: DC3D's own); o { chest, head, weapon, offhand: tiers 1..12,
 *                            helm: bool (a head piece worn), cape: bool (the look has a cape), set: the gear set (gearSet; left
 *                            out: the body's own design's) } (a number: every tier)
 *     .update(fig, dt)       after the figure's DC3D update: puts the body and its gear on once the figure and the files are ready,
 *                            again when DC3D stands up a fresh copy (after a death); swings the cape; the hit flash
 *     .ready(fig) -> Promise  resolves once the body (and its gear) is on and every texture has loaded (portraits)
 *     .detach(fig)           take it off (before the figure is dropped)
 *     .info(fig) -> the body's key ('warden', 'base', 'vow', 'dwork', ...) | 'dc3d';  .gearInfo(fig) -> { helm, cape, weapon, shield, offhand, bow, quiver, book, censer } (names shown, or null), capeAngles, attach (the attach's serial)
 *
 * A body file (tools/afk-heroes/pack.py) is an image-to-3D model bound in its A-pose: a skinned mesh whose bones are THREE.Bones
 * added as children of the DC3D joints it names (hips, torsoIn, neck, head; per side hip, knee, ankle, sh, el, hand), the way
 * DC3D's own skinned kits are bound (skfKit). So every DC3D clip, the death ragdoll and work3d.js's IK pose drive it with no copying.
 * Before binding, the rig is fitted to the body: the hips' height (rig.hipY), the leg and shoulder sockets, the neck and head, and the
 * lengths of thigh, shin, upper arm and forearm (the offset groups between the joints) are set from the body's joints, and the
 * joints are turned into the body's A-pose (arms out, legs apart: rotations aimed down each bone), then the bones are made and bound.
 * DC3D re-poses every joint each frame, so the A-pose lasts only for the bind. DC3D's own body and armour meshes stay in the figure
 * (its death ragdoll measures them, work3d seats hats on the head's) but go to layer 31, which no camera or shadow draws; the
 * weapon, shield and off-hand pieces stay drawn unless the body's set has its own. A missing file leaves the DC3D figure as it was.
 *
 * The gear art (tools/afk-heroes/gear.py + packgear.py: art/heroes/<name>.js, window.AFKArt['gear_<name>'], metres, +Y up, +Z the
 * front, colour / normal / metal maps): the helm sits on the head (fitted to the head's own points at the bind, the head drawn a
 * little smaller inside it), the sword in DC3D's weapon frame with its grip in the body's fist, the shield in DC3D's shield frame
 * (its face out, its height along the forearm), the cape a skinned sheet of its own: a fixed yoke on the upper back and two
 * pendulum bones (the upper and lower halves) swung by gravity and the back's own motion, kept behind the legs and off the ground.
 * Steel in the gear (and the plate) is tinted by its tier like the plate (METAL_TINT / METAL_ROUGH).
 * ========================================================================== */
(function () {
  'use strict';
  var HIDE_LAYER = 31;
  var KEEP = ['weapon', 'shield', 'offWpn', 'tome', 'ranged', 'bow', 'quiver'];
  // the plate's tint by tier (our metals over the model's own steel, which reads as iron): copper .. worldheart
  var METAL_TINT = ['#c8825a', '#ffffff', '#6a6e78', '#e4ecf8', '#6a9a82', '#b4c4e0', '#c8a060', '#f0c870', '#6a5a82', '#f4f8ff', '#80c0c0', '#b05040'];
  var METAL_ROUGH = [1.1, 1.0, 0.95, 0.85, 0.85, 0.8, 0.8, 0.75, 0.75, 0.7, 0.65, 0.65];

  // ---------------------------------------------------------------- the bodies (the rollout adds entries here)
  var GUARD2 = { at: [0.32, -0.5, 0.62], dir: [-0.56, 0.72, 0.42], edge: [0.1, 0, 1] };
  var GUARD2R = { at: [0.3, -0.5, 0.62], dir: [-0.75, 0.65, 0.2], edge: [0.1, 0, 1] };   // (the portraits: the haft further out over the shoulder, the face clear)
  var BODIES = {
    warden: { cls: 'warden', people: 'human', key: 'warden', bare: 'base',
      set: { helm: 'warden_helm', cape: 'warden_cape', weapon: 'warden_sword', shield: 'warden_shield', fit: { helm: { closed: true } } } },
    // the Dwarf Vowblade: steel and brass plate over a pale blue tabard; an open helm, a one-handed warhammer, a round shield
    vow: { cls: 'vow', people: 'dwarf', key: 'vow', bare: 'dwork',
      set: { helm: 'vow_helm', weapon: 'vow_hammer', shield: 'vow_shield', fit: { weapon: { len: 0.7, grip: 0.03, shape: [[0.3, 1, 0.3], [0.38, 0.8, 0.4], [0.661, 0.8, 0.625]] }, shield: { h: 0.66, small: { h: 0.56 } },
        helm: { w: 1.22, snout: 0.4, small: { w: 1.06, shrink: 0.78, top: 0.012 } } },
      // (a ready stance between blows: the fist at the hip, the hammer tipped forward and out, its head under the chin's height)
      pose: { idle: { w: { sh: [0.25, 0, 0.1], hand: [0.5, 0, -0.4] } } } } },
    // the Wood Elf Stalker: dark green and brown leather, a leather skirt, knee guards and tall boots, the hood down; a yew longbow
    // (its string and arrow DC3D's own, drawn between the art's nocks) and a back quiver of green and brown leather
    stalker: { cls: 'stalker', people: 'woodelf', key: 'stalker', bare: 'elfwork',
      set: { bow: 'stalker_bow', quiver: 'stalker_quiver',
        // (the portrait: both arms let down; the bow hand not turned - DC3D keeps the bow upright by the forearm's own angle)
        pose: { rest: { w: { sh: [0.3, 0, 0.12], el: 0.35 }, o: { sh: [0.3, 0, 0.1], el: 0.3 } } } } },
    // the Tiefling Hexbinder: a knee-length dark violet wool coat over a charcoal tunic, belts with pouches and bone charms, small
    // ram's horns curled close round the head; a blackthorn wand with a violet crystal in a bone claw, a closed grimoire in the
    // off hand (no hood: the horns curl over the ears)
    hex: { cls: 'hex', people: 'tiefling', key: 'hex', bare: 'tfwork',
      set: { weapon: 'hex_wand', book: 'hex_grimoire', fit: { weapon: { len: 0.46, grip: 0.0 }, book: { pos: [-0.012, -0.02, 0.095], rot: [0, Math.PI / 2, 0] } },
        // (between casts the book arm hangs a little out at the side, the book upright on the palm's outer side with the fingers
        // round its cover, the fore edge forward - DC3D holds its open tome up to read, and a shut book there hid the face)
        // (a cast: the shut book presented to the foe, the forearm up before the shoulder, not held up to read)
        pose: { idle: { o: { sh: [0.5, 0, -0.55], el: 0.6 } }, cast: { book: { at: [0.12, -0.3, 0.56], pole: [0.5, -1, -0.2] } } } } },
    // the Half-Orc Bloodreaver: grey-green skin, small lower tusks, a black hair knot; a charcoal wolf-fur mantle over both shoulders, a
    // laced dark brown leather jerkin with a cross strap, bracers over wraps, a kilt of leather strips over dark trousers, fur-topped
    // boots; a two-handed greataxe, a black forged head with a back spike on an ash haft (no helm: the ones made closed over the face; no off-hand)
    reaver: { cls: 'reaver', people: 'orc', key: 'reaver', bare: 'orcwork',
      set: { weapon: 'reaver_axe', fit: { weapon: { len: 1.4, grip: -0.18, two: 0.18, shape: [[-0.421, 0.66, -0.421], [0.42, 0.62, 0.42], [0.54, 1, 0.54]] } },
        // (the guard: the fists before the belt and the breastbone, the haft slanted up and out over the right shoulder's side, the
        // blade forward - the face clear; at: the right fist from its shoulder in arm lengths, dir: the haft's way, butt to head,
        // edge: the way the blade looks; all in the figure's own frame, x its left)
        pose: { idle: { hold: GUARD2 }, rest: { hold: GUARD2R } } } },
    // the Halfling Cutpurse (1.19 m: `h`, the body's own height; its gear in that body's metres): short chestnut curls, stubble, a
    // fitted dark leather jerkin with small iron buckles, a grey wool hood down on a short shoulder cape, a belt with pouches and a
    // sheathed knife, fingerless gloves, dark wool trousers, soft boots; a long dagger in the right hand and a plain dirk in the
    // left (DC3D's twin knives: the off-hand blade its offWpn); no hood up (see WEAK_SPOTS)
    purse: { cls: 'purse', people: 'halfling', key: 'purse', h: 1.19, bare: 'hlwork',
      set: { weapon: 'purse_dagger', offhand: 'purse_dirk', fit: { weapon: { len: 0.4, grip: 0.01, max: 0.44 }, offhand: { len: 0.3, grip: 0.01, max: 0.34 } } } },
    // the Gnome Pyromancer (1.085 m): white swept-back hair, a short white beard, large ears; a long ember-red wool robe with a charred
    // ragged hem under an open charcoal over-robe, a short padded mantle, a belt with pouches and vials, leather bracers, soft boots; a
    // gnarled blackened staff with an iron claw cage round a charred ember, its cracks glowing, and a pierced brass censer hung on a short chain from the
    // off hand (in place of DC3D's open tome: the arm hangs, the censer swings); no hood (the wild hair is the look)
    pyro: { cls: 'pyro', people: 'gnome', key: 'pyro', h: 1.085, bare: 'gnwork',
      set: { weapon: 'pyro_staff', censer: 'pyro_censer', fit: { weapon: { len: 1.3, grip: 0.1, max: 1.78, foot: 0.325, shape: [[-0.325, 0.74, -0.325], [0.68, 0.74, 0.68], [0.78, 1, 0.78]], ember: [0, 0.875, 0], glow: [1.0, 0.2, 0.02], glowLo: 0.12, glowHi: 0.4 }, censer: { max: 0.33 } },
        // (the portrait: the weapon arm left as DC3D's idle holds it, the staff upright beside the body - the default rest tips the
        // weapon down and a 1.3 m staff then lay across the picture; framed on the body alone, so the tall staff does not shrink a
        // small figure in the frame)
        pose: { rest: { frame: 'body', o: { sh: [0.25, 0, 0.12], el: 0.3 } } } } },
    // the Dragonborn Lanternbearer (1.89 m: DC3D's dragonborn dcH 0.9288 against a man's 0.86 at 1.75 m): a reptile head with a short
    // snout, amber slit eyes and a low crest of bony spines over the skull (no tall horns), bronze-brown scales on the head, neck and
    // hands; a steel breastplate with a small gold sun disc and rounded pauldrons over mail sleeves, vambraces, a knee-length cream
    // linen surcoat skirt over a mail skirt, plate greaves and sabatons, a belt with a small brass lantern at the hip; a flanged steel
    // mace and a hand lantern of black iron and brass hung from the off hand by its tall handle (in place of DC3D's tome: the censer's pendulum,
    // its flame and panes glowing - an emissive, no light); no helm (the pictures put a second lizard head in it)
    lantern: { cls: 'lantern', people: 'dragonborn', key: 'lantern', h: 1.89, bare: 'dbwork',
      set: { weapon: 'lantern_mace', censer: 'lantern_relic', fit: { weapon: { len: 0.62, grip: 0.03, shape: [[0.25, 1, 0.25], [0.33, 0.7, 0.33], [0.597, 0.7, 0.53]] }, censer: { len: 0.44, d: 1.6, max: 0.46, lamp: true, glow: [0.95, 0.45, 0.13], glowLo: 0.2, glowHi: 0.75 } },
        // (the portrait: the lantern arm a little out from the skirt, or the lantern hangs behind it)
        pose: { rest: { w: { sh: [0.45, 0, 0.1], el: 0.5, hand: [2.2, 0, -1.0] }, o: { sh: [0.35, 0, -0.5], el: 0.3 } } } } }
  };
  var WORK = { human: 'base', dwarf: 'dwork', woodelf: 'elfwork', tiefling: 'tfwork', orc: 'orcwork', halfling: 'hlwork', gnome: 'gnwork', dragonborn: 'dbwork' };
  // how each gear piece of a set fits (metres): the helm's width over the head's, the cape's width over the shoulders' and its
  // hem's height, the sword's length, the shield's height; a weapon's `two` (metres from the right fist down the haft to the left, or a DC3D blow name: 'chop2', 'cleave2') holds it
  // in both hands with DC3D's own two-hand pose and that blow (a number: the chop), the left hand put on the art's own haft (offHand)
  // helm: `closed` (no face opening: the whole head, tusks, snout and hair, is kept inside the steel), `snout` how much of a muzzle
  // past the brim of an open helm is left; `small` a short body's own numbers (SMALL_H); `max` a held piece's longest, real metres;
  // `shape` [[art y, width factor, new y] ...]: a piece's profile redrawn along its height (a thinner haft, a smaller head)
  var FIT = { helm: { w: 1.32, top: 0.02, shrink: 0.9, small: { w: 1.1, shrink: 0.75, top: 0.012 } }, cape: { w: 1.7, hem: 0.36, gap: 0.018 }, weapon: { len: 1.02, grip: 0.035 }, shield: { h: 0.78, small: { h: 0.64 } },
    // an off-hand blade's length and grip (DC3D's offWpn frame: as the weapon's)
    offhand: { len: 0.3, grip: 0.03 },
    // a bow's length nock to nock, its brace (how far the string stands behind the grip, over the length) and the extra bend at a
    // full draw; a quiver's height (arrows in) and its gap off the back
    bow: { len: 1.45, brace: 0.11, flex: 0.5 }, quiver: { h: 0.78, gap: 0.01 },
    // a book held in the off hand: its height, and its place in the hand's frame (pos metres from the fist, rot radians x y z)
    book: { h: 0.27, pos: [0, 0, 0], rot: [0, 0, 0] },
    // a censer hung from the off hand: its length ring to foot (the art's origin its ring), and its pendulum (a weight on a chain in
    // the world, whatever the arm does: d: damping a second, lean: the furthest it swings from hanging straight down, radians);
    // lamp: it gives light (scene3d's lantern light at its middle)
    censer: { len: 0.28, d: 1.8, lean: 0.48 } };
  // a head's own width over its points' (the Dragonborn's jaw spines stand out at its sides: a helm fits the skull, the spines lie under it), and how far
  // the skull's middle lies behind the points' (its snout; metres);
  // and how much higher a hat sits on it (a share of the head's height: a man's hat came down over its eyes), set back from the snout by a share of its depth and tipped back off it (radians)
  var HEADW = { dbwork: [0.8, 0.045, 0.2, 0.2, -0.4], lantern: [0.8, 0.045, 0.2, 0.2, -0.4] };
  // the bodies whose long skirts swing (skirt(): four panels hung at the waist)
  var STRAY = { lantern: 0.21, hex: 0.27, warden: 0.33, vow: 0.4 };
  var SKIRTS = { hex: 1, pyro: 1, lantern: 1 };
  // a set's own stance over DC3D's clips (radians, blended in over 0.15 s): `idle` while the figure idles, walks or flinches in a
  // fight, `rest` in the portraits (the weapon held low and the face clear). w: the weapon arm (a bow's: the left), o: the other arm;
  // sh [x, y, z] a turn of the shoulder and hand [x, y, z] a turn of the fist (and what it holds), both about the joint in the
  // figure's own frame: x > 0 pitches forward and down (a weapon's head toward the foe, an arm back and down), z > 0 rolls outward
  // (mirrored for the left), y yaws; el straightens the elbow by that much
  var POSE = { rest: { w: { sh: [0.45, 0, 0.1], el: 0.5, hand: [2.2, 0, -1.0] }, o: { sh: [0.35, 0, 0.1], el: 0.3 } } };
  function design(cls) { for (var k in BODIES) if (BODIES[k].cls === cls) return BODIES[k]; return null; }
  function pick(spec, work) {
    if (!spec) return null;
    var d = design(spec.cls), own = d && d.people === spec.people, race = WORK[spec.people] || null;
    if (work) return race || (own ? d.key : null);
    if (own) return spec.gear && spec.gear.chest ? d.key : (d.bare || race || d.key);
    return race;
  }
  function gearSet(spec, work) { if (!spec || work) return null; var d = design(spec.cls); return d && d.set || null; }
  function setOf(key) { for (var k in BODIES) if (BODIES[k].key === key) return BODIES[k].set || null; return null; }
  // the height (metres) of the body a set was made for: its gear's sizes are that body's metres (1.75 unless the design says `h`)
  function setH(set) { for (var k in BODIES) if (set && BODIES[k].set === set) return BODIES[k].h || 1.75; return 1.75; }
  function names(set) { var o = []; if (set) for (var p in set) if (p !== 'fit' && p !== 'pose' && typeof set[p] === 'string') o.push(set[p]); return o; }
  // a piece's fit on a body `real` metres tall: FIT, the set's own over it, and for a short body (under SMALL_H: a Halfling, a Gnome,
  // whose heads are big for their bodies) the kind's `small` over those
  var SMALL_H = 1.3, UPM = 0.86 / 1.75;   // (UPM: figure units a real metre - a man of 1.75 m is 0.86 high)
  function fitOf(set, kind, real) {
    var f = {}, a = FIT[kind], b = set && set.fit && set.fit[kind], k;
    for (k in a) f[k] = a[k]; for (k in b) f[k] = b[k];
    if (real && real < SMALL_H && f.small) for (k in f.small) f[k] = f.small[k];
    return f;
  }
  // a held piece's length in its design body's metres, kept between `min` and `max` real metres on whoever holds it (k: the figure's
  // units a design metre): the Halfling's dagger is not a short sword on a man, nor the Gnome's staff a pole
  function clampLen(F, k) { var r = F.len * k / UPM; return F.max && r > F.max ? F.len * F.max / r : F.min && r < F.min ? F.len * F.min / r : F.len; }

  function create(o) {
    var T = o.T, onChange = o.onChange || function () {};
    var ST = {}, GEO = {}, TEX = {}, PEND = 0, WAIT = [];
    var V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3(), Q1 = new T.Quaternion();

    function settle() { if (PEND > 0) return; var w = WAIT; WAIT = []; w.forEach(function (f) { f(); }); }
    // an art file: 'hero_<key>' (a body) or 'gear_<name>' (a gear piece), both from art/heroes/
    function file(nm, path) {
      var A = window.AFKArt;
      if (A && A[nm]) { ST[nm] = 'ok'; return A[nm]; }
      if (!ST[nm] && typeof document !== 'undefined') {
        ST[nm] = 'loading'; PEND++;
        var s = document.createElement('script'); s.src = 'art/heroes/' + path + '.js'; s.async = true;
        s.onload = function () { ST[nm] = window.AFKArt && window.AFKArt[nm] ? 'ok' : 'bad'; PEND--; onChange(path); settle(); };
        s.onerror = function () { ST[nm] = 'none'; PEND--; onChange(path); settle(); };
        document.head.appendChild(s);
      }
      return null;
    }
    function data(key) { return file('hero_' + key, key); }
    function gdata(name) { return name ? file('gear_' + name, name) : null; }
    function gearDone(name) { var s = ST['gear_' + name]; return !name || s === 'ok' || s === 'none' || s === 'bad'; }
    function want(key, set) {
      var d = data(key);
      names(set === undefined ? setOf(key) : set).forEach(gdata);
      return d;
    }
    function b64(s, Type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
    // a mesh in the figure's frame: metres x k (k: the figure's units per metre; 1 for the gear, scaled by its node)
    function geo(nm, d, k, skin) {
      var id = nm + ':' + k.toFixed(5); if (GEO[id]) return GEO[id];
      var p = b64(d.p, Uint16Array), B = d.box, nv = p.length / 3, pos = new Float32Array(nv * 3);
      for (var i = 0; i < nv; i++) for (var a = 0; a < 3; a++) pos[i * 3 + a] = (B[a] + (B[a + 3] - B[a]) * p[i * 3 + a] / 65535) * k;
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true));
      if (d.t) g.setAttribute('tangent', new T.BufferAttribute(b64(d.t, Int8Array), 4, true));
      g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true));
      if (skin) {
        g.setAttribute('skinIndex', new T.BufferAttribute(b64(d.si, Uint8Array), 4));
        g.setAttribute('skinWeight', new T.BufferAttribute(b64(d.sw, Uint8Array), 4, true));
      }
      if (skin) unstray(nm.slice(5), d, g, k);
      g.setIndex(new T.BufferAttribute(b64(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
      g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
      GEO[id] = g; return g;
    }
    // points at the belt and the skirt that the A-pose's hanging hands lent some weight to (the lantern at the Lanternbearer's hip was
    // drawn out to a spike up to the raised arm in a cast): further than STRAY from the forearm's line, that weight goes to the hips, or
    // above the waist to the chest. (metres of a 1.75 m body: each body's gap between its sleeve and its strays)
    function unstray(key, d, g, k) {
      var lim = STRAY[key]; if (!lim) return; lim *= (d.h || 1.75) / 1.75;
      var pa = g.attributes.position, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, H = d.hosts, hips = H.indexOf('hips'), chest = H.indexOf('torsoIn'), P = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3(), Q = new T.Vector3();
      [['R', -1], ['L', 1]].forEach(function (q) {
        var e = H.indexOf('el' + q[1]), h = H.indexOf('hand' + q[1]); A.fromArray(d.joints['el' + q[0]]); B.fromArray(d.joints['hand' + q[0]]).sub(A);
        for (var i = 0; i < pa.count; i++) for (var j = i * 4; j < i * 4 + 4; j++) {
          if (!sw[j] || (si[j] !== e && si[j] !== h)) continue;
          P.fromBufferAttribute(pa, i).multiplyScalar(1 / k); Q.subVectors(P, A);
          var t = Math.max(0, Math.min(1.35, Q.dot(B) / B.lengthSq()));
          if (Q.addScaledVector(B, -t).length() > lim) si[j] = P.y < d.joints.hips[1] + 0.12 ? hips : chest;
        }
      });
    }
    // a piece's geometry with its profile redrawn along its height (FIT's `shape`), cached; its box with it
    function shaped(nm, d, shape) {
      if (!shape) return { g: geo(nm, d, 1, false), box: d.box };
      var id = nm + '~' + JSON.stringify(shape); if (GEO[id]) return GEO[id];
      var g = geo(nm, d, 1, false).clone(), pa = g.attributes.position, n = shape.length;
      for (var i = 0; i < pa.count; i++) {
        var y = pa.getY(i), a = shape[0], b = a, j = 0;
        while (j < n && shape[j][0] < y) j++;
        a = shape[Math.max(0, j - 1)]; b = shape[Math.min(n - 1, j)];
        var u = b[0] > a[0] ? (y - a[0]) / (b[0] - a[0]) : 0, k = a[1] + (b[1] - a[1]) * u, ny = a === b ? a[2] + (y - a[0]) : a[2] + (b[2] - a[2]) * u;
        pa.setXYZ(i, pa.getX(i) * k, ny, pa.getZ(i) * k);
      }
      g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
      var q = g.boundingBox;
      return (GEO[id] = { g: g, box: [q.min.x, q.min.y, q.min.z, q.max.x, q.max.y, q.max.z] });
    }
    function tex(nm, d, which, srgb) {
      var id = nm + ':' + which; if (TEX[id] !== undefined) return TEX[id];
      if (!d || !d.tex || !d.tex[which]) return (TEX[id] = null);
      var img = new Image(), t = new T.Texture(img);
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 8; PEND++;
      img.onload = function () { t.needsUpdate = true; PEND--; onChange(nm); settle(); };
      img.onerror = function () { PEND--; settle(); };
      img.src = d.tex[which];
      return (TEX[id] = t);
    }
    // the material: colour, normal and (where there is one) the metal map; the steel tinted by tier, a warm hurt tint (uHurt)
    function material(nm, d, tier, opt) {
      opt = opt || {};
      var mr = tex(nm, d, 'mr', false), i = Math.max(0, Math.min(11, (tier || 2) - 1));
      var m = new T.MeshStandardMaterial({ map: tex(nm, d, 'col', true), normalMap: tex(nm, d, 'nrm', false), roughness: 0.82, metalness: 0 });
      m.normalScale.set(opt.ns || 0.8, opt.ns || 0.8);
      if (opt.side) m.side = opt.side;
      var tint = new T.Color(opt.noTint ? '#ffffff' : METAL_TINT[i]);
      if (mr) { m.roughnessMap = mr; m.metalnessMap = mr; m.metalness = opt.metal || 0.62; m.roughness = opt.noTint ? 1 : METAL_ROUGH[i] * (opt.rough || 1); }
      // (the map's R: 1 takes the tier's tint, 0 is metal of its own colour - brass)
      // (opt.glow [r, g, b]: the piece's bright texels - a lantern's flame and lit panes - give off that light; an emissive only, no
      // light of its own: a new point light would change every program's light count and rebuild them all)
      var tintOn = !!(mr && !opt.noTint), glow = opt.glow ? new T.Color(opt.glow[0], opt.glow[1], opt.glow[2]) : null;
      if (tintOn || glow) {
        m.onBeforeCompile = function (sh) {
          var pre = '', fs = sh.fragmentShader;
          if (tintOn) {
            sh.uniforms.uTint = { value: tint }; pre += 'uniform vec3 uTint;\n';
            fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint, texture2D(metalnessMap, vMetalnessMapUv).b * smoothstep(0.55, 0.85, texture2D(metalnessMap, vMetalnessMapUv).r));');
          }
          if (glow) {
            sh.uniforms.uGlow = { value: glow }; pre += 'uniform vec3 uGlow;\n';
            fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uGlow * smoothstep(' + (opt.glowLo || 0.45).toFixed(3) + ', ' + (opt.glowHi || 0.8).toFixed(3) + ', dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));');
          }
          sh.fragmentShader = pre + fs;
        };
        m.customProgramCacheKey = function () { return 'afkbody-' + (tintOn ? 'tint' : '') + (glow ? '-glow' + (opt.glowLo || 0.45) + '-' + (opt.glowHi || 0.8) : ''); };
      }
      m.userData.tint = tint; m.userData.glow = glow; m.userData.afkBody = true;
      return m;
    }

    // ---------------------------------------------------------------- fitting the rig and binding
    function lenNode(from, to) {   // the offset group between two joints (the one that carries the bone's length)
      var n = to.parent, best = null;
      while (n && n !== from) { if (Math.abs(n.position.y) > 1e-4) best = n; n = n.parent; }
      return best;
    }
    // a joint turned (x then z, DC3D's order) so its bone (local -Y) points at a point given in the figure's frame
    function aim(j, tgtFig, fo) {
      j.rotation.set(0, 0, 0); j.updateWorldMatrix(true, false);
      j.getWorldPosition(V1); V2.copy(tgtFig); fo.localToWorld(V2);
      var pinv = new T.Matrix4().copy(j.parent.matrixWorld).invert();
      V1.applyMatrix4(pinv); V2.applyMatrix4(pinv);
      var d = V2.sub(V1).normalize();
      var phi = Math.asin(Math.max(-1, Math.min(1, d.x))), alpha = Math.atan2(-d.z, -d.y);
      j.rotation.set(alpha, 0, phi); j.updateWorldMatrix(true, false);
    }
    var ATTN = 0;   // (attaches so far: info for tests)
    function attach(fig, key, opt) {
      var h = fig.h, E = h.e, r = E && E.rig, d = data(key); if (!r || !d) return null;
      var by = function (a, s) { for (var i = 0; i < a.length; i++) if (a[i].s === s) return a[i]; return null; };
      var Ar = by(r.arms, -1), Al = by(r.arms, 1), Lr = by(r.legs, -1), Ll = by(r.legs, 1);
      if (!Ar || !Al || !Lr || !Ll || !r.hips || !r.torso || !r.torsoIn || !r.head) return null;
      // (kb: the figure's units a metre of this body - the body file's height `h` (1.75 m unless the spec gave another: a Halfling's
      // 1.19) fills the rig's height; k: the same for the set's gear, by its own design body's height, so a piece keeps its size
      // against the body it was made for: the warden's sword on a Halfling is a Halfling's sword, the Cutpurse's dagger on a Human
      // a Human's)
      var set = opt.set === undefined ? setOf(key) : opt.set;
      var fo = h.object3D, kb = (E.dcH || 0.86) / (d.h || 1.75), k = (E.dcH || 0.86) / setH(set), Jd = d.joints, J = {};
      for (var nm in Jd) J[nm] = new T.Vector3(Jd[nm][0] * kb, Jd[nm][1] * kb, Jd[nm][2] * kb);
      // (a fresh DC3D copy stands in the template's pose: the joints we fit are zeroed first)
      var joints = [r.hips, r.torso, r.torsoIn, r.neck, r.head, Ar.sh, Ar.el, Ar.hand, Al.sh, Al.el, Al.hand, Lr.hip, Lr.knee, Lr.ankle, Ll.hip, Ll.knee, Ll.ankle];
      joints.forEach(function (j) { if (j) j.rotation.set(0, 0, 0); });
      r.hips.position.x = 0;
      fo.updateMatrixWorld(true);
      var inP = function (obj, v) { V1.copy(v); fo.localToWorld(V1); return obj.worldToLocal(V1).clone(); };
      var unit = function (obj) { obj.getWorldScale(V2); var s0 = V2.x; fo.getWorldScale(V2); return s0 / V2.x; };   // figure units per joint unit
      // the hips (DC3D keeps them rig.hipY up in their parent: the pose sets hips.position.y from it each frame)
      if (r.afkHipDC === undefined) r.afkHipDC = r.hipY;   // (DC3D's own: work3d kneels and crouches to it)
      var hp = inP(r.hips.parent, J.hips); r.hipY = hp.y; r.hips.position.y = hp.y; r.hips.updateWorldMatrix(true, true);
      r.afkAnkleY = (J.ankleR.y + J.ankleL.y) / 2;   // (work3d plants the soles, not the ankle joints, on the ground)
      if (fig.afkWork) fig.afkWork.hipY0 = r.hipY;   // (work3d's kit, made before the body came)
      // legs: the sockets, the lengths, the A-pose stance
      [[Lr, 'R'], [Ll, 'L']].forEach(function (q) {
        var L = q[0], s = q[1];
        L.hip.position.copy(inP(L.hip.parent, J['hip' + s])); L.hip.updateWorldMatrix(true, true);
        var u = unit(L.hip), n1 = lenNode(L.hip, L.knee), n2 = lenNode(L.knee, L.ankle);
        if (n1) n1.position.y = -J['hip' + s].distanceTo(J['knee' + s]) / u;
        if (n2) n2.position.y = -J['knee' + s].distanceTo(J['ankle' + s]) / u;
        aim(L.hip, J['knee' + s], fo); aim(L.knee, J['ankle' + s], fo); L.ankle.rotation.set(0, 0, 0);
      });
      // neck and head
      if (r.neck) { r.neck.position.copy(inP(r.neck.parent, J.neck)); r.neck.updateWorldMatrix(true, true); }
      r.head.position.copy(inP(r.head.parent, J.head)); r.head.updateWorldMatrix(true, true);
      // arms: the shoulders, the lengths (the hand joint sits 0.015 below the forearm's end group), the A-pose
      [[Ar, 'R'], [Al, 'L']].forEach(function (q) {
        var A = q[0], s = q[1];
        A.sh.position.copy(inP(A.sh.parent, J['sh' + s])); A.sh.updateWorldMatrix(true, true);
        var u = unit(A.sh), n1 = lenNode(A.sh, A.el), n2 = lenNode(A.el, A.hand);
        if (n1) n1.position.y = -J['sh' + s].distanceTo(J['el' + s]) / u;
        if (n2) n2.position.y = -(J['el' + s].distanceTo(J['wr' + s]) / u - Math.abs(A.hand.position.y));
        aim(A.sh, J['el' + s], fo); aim(A.el, J['wr' + s], fo); A.hand.rotation.set(0, 0, 0);
      });
      fo.updateMatrixWorld(true);
      // the fist's centre down the hand (work3d holds its tools there; DC3D's own weapon pivot is unchanged)
      r.afkGripY = [Ar, Al].map(function (A, i) { var g = A.hand.worldToLocal(fo.localToWorld(V1.copy(J[i ? 'handL' : 'handR']))); return Math.min(-0.04, g.y); });
      if (fig.afkWork && fig.afkWork.r === r) { fig.afkWork.gR.position.y = r.afkGripY[0]; fig.afkWork.gL.position.y = r.afkGripY[1]; fig.afkWork.arm.forEach(function (c) { c.len = 0; }); }
      // the bones, children of the joints, and the skin bound where they stand now
      var host = { hips: r.hips, torsoIn: r.torsoIn, neck: r.neck || r.torsoIn, head: r.head,
        'hip-1': Lr.hip, 'knee-1': Lr.knee, 'ankle-1': Lr.ankle, 'sh-1': Ar.sh, 'el-1': Ar.el, 'hand-1': Ar.hand,
        hip1: Ll.hip, knee1: Ll.knee, ankle1: Ll.ankle, sh1: Al.sh, el1: Al.el, hand1: Al.hand };
      var bones = d.hosts.map(function (n) { var b = new T.Bone(); b.name = 'afkBody:' + n; host[n].add(b); return b; });
      fo.updateMatrixWorld(true);
      var g = geo('hero_' + key, d, kb, true); if (!g) return null;
      var mesh = new T.SkinnedMesh(g, material('hero_' + key, d, opt.chest));
      mesh.name = 'afkBody:' + key; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.afkOwn = true;
      fo.add(mesh); mesh.updateMatrixWorld(true);
      mesh.bind(new T.Skeleton(bones), mesh.matrixWorld);
      var B = { n: ++ATTN, key: key, sig: sig(key, opt), e: E, mesh: mesh, bones: bones, gear: [], mats: [mesh.material], cape: null, shown: {} };
      // the body's own head (the points the head bone carries, in the head joint's frame, as bound): work3d seats its hats on it - DC3D's
      // own head mesh, hidden inside, is smaller and lower than a crested or long-haired head (the Dragonborn's cap sat over its eyes)
      var hb0 = headBox(d, mesh, r); if (hb0) { r.afkHeadBox = [hb0.min.x, hb0.min.y, hb0.min.z, hb0.max.x, hb0.max.y + (hb0.max.y - hb0.min.y) * (HEADW[key] ? HEADW[key][2] : 0), hb0.max.z - (hb0.max.z - hb0.min.z) * (HEADW[key] ? HEADW[key][3] : 0)]; B.headBoxOf = r; } r.afkHatTip = HEADW[key] ? HEADW[key][4] : 0;
      // (the head's points and their share of the head bone, with the way from the bound body to the head joint: tuckHead works from these)
      var hi0 = d.hosts.indexOf('head'), si0 = g.attributes.skinIndex, sw0 = g.attributes.skinWeight, hw0 = [];
      for (var v0 = 0; v0 < si0.count; v0++) { var hq = 0; for (var j0 = 0; j0 < 4; j0++) if (si0.getComponent(v0, j0) === hi0) hq += sw0.getComponent(v0, j0); if (hq > 0.05) hw0.push([v0, Math.min(1, hq)]); }
      B.headSkin = { g: g, w: hw0, head: r.head, toHead: new T.Matrix4().copy(r.head.matrixWorld).invert().multiply(mesh.matrixWorld), shrink: function () { return B.headBone ? B.headBone.scale.x : 1; } };
      r.afkTuck = function (obj) { if (!(B.shown && B.shown.helm)) tuckHead(B, obj, { gap: 0.012 * kb, low: 0.12 }); };   // (work3d's hats)
      if (SKIRTS[key]) skirt(B, { r: r, fo: fo, k: kb, J: J, d: d, mesh: mesh, Lr: Lr, Ll: Ll });
      // the set's gear
      var ctx = { fig: fig, r: r, fo: fo, k: k, real: (E.dcH || 0.86) / UPM, J: J, d: d, mesh: mesh, bones: bones, key: key, unit: unit, Ar: Ar, Al: Al, Lr: Lr, Ll: Ll };
      var own = new Set();
      B.set = set || null;
      if (set) {
        ctx.set = set;
        if (set.helm && opt.helm) wearHelm(B, ctx, set.helm, opt.head);
        if (set.cape && opt.cape) wearCape(B, ctx, set.cape);
        if (set.weapon && r.weapon) { if (holdIn(B, ctx, set.weapon, r.weapon, 'weapon', opt.weapon)) own.add(r.weapon); }
        if (set.shield && r.shield) { if (holdIn(B, ctx, set.shield, r.shield, 'shield', opt.offhand)) own.add(r.shield); }
        if (set.offhand && r.offWpn) { if (holdIn(B, ctx, set.offhand, r.offWpn, 'offhand', opt.offhand)) own.add(r.offWpn); }
        if (set.bow && r.bowPiv) holdBow(B, ctx, set.bow, opt.weapon);
        if (set.quiver && r.quiver) { if (wearQuiver(B, ctx, set.quiver, opt.chest)) own.add(r.quiver); }
        if (set.book) { if (holdBook(B, ctx, set.book, opt.offhand) && r.tome) own.add(r.tome); }
        // (a censer: DC3D's tome hidden and let go of - rig.tome is what raises DC3D's off arm to read it; put back when the body comes off)
        if (set.censer) { if (holdCenser(B, ctx, set.censer, opt.offhand) && r.tome) { own.add(r.tome); B.tomeWas = { r: r, tome: r.tome }; r.tome = null; } }
      }
      // a set's two-handed weapon (fit.weapon.two: the Bloodreaver's greataxe, where DC3D's look carries a one-handed battleaxe):
      // DC3D's own two-hand flags on the rig - the left hand on the haft below the right (m3dGrip2), the guard between blows and the
      // overhead chop ('chop2'); DC3D's own flags put back when the body comes off
      var fw = set && set.weapon && set.fit && set.fit.weapon;
      if (fw && fw.two && r.weapon && own.has(r.weapon)) {
        B.twoWas = { twoHand: r.twoHand, grip2: r.grip2, swing: r.swing, r: r };
        r.twoHand = true; r.grip2 = 1; r.swing = typeof fw.two === 'string' ? fw.two : 'chop2';
      }
      // (a two-handed weapon: DC3D measured the off hand's grip below the fist and the arm's reach once, on its own figure - measured
      // again now on the fitted arms and the weapon as held, the art included)
      if (r.grip2) { r.g2 = null; r.g2arm = null; }
      // DC3D's own body out of sight (kept in the figure for its ragdoll and the hat's seat); the weapon and the off-hand drawn
      // unless the set brought its own
      var keep = new Set(); KEEP.forEach(function (kk) { var x = r[kk]; if (x && x.isObject3D && !own.has(x)) x.traverse(function (m) { keep.add(m); }); });
      // (sprites and points too: DC3D's fire staff carries a glow sprite at its head, left floating beside a set's own staff)
      E.holder.traverse(function (m) { if ((m.isMesh || m.isSprite || m.isPoints) && !keep.has(m) && !m.userData.afkOwn) { m.layers.set(HIDE_LAYER); m.userData.afkHid = true; } });
      // (DC3D's own pieces the set replaces are not drawn at all: a dropped weapon falls in the box of what is visible in it (m3dRbObb), and
      // DC3D's bow arc, wider than our bow, kept the bow 9 cm off the floor)
      own.forEach(unseen); if (B.bow && r.bowPiv) unseen(r.weapon || r.bowPiv);
      return B;
    }
    function unseen(node) { if (node) node.traverse(function (m) { if ((m.isMesh || m.isSprite || m.isPoints) && !m.userData.afkOwn && m.layers.mask !== 1 && m.visible) { m.visible = false; m.userData.afkUnseen = true; } }); }
    function sig(key, o) { return key + '|' + [o.chest, o.head, o.weapon, o.offhand, o.helm ? 1 : 0, o.cape ? 1 : 0].join(',') + '|' + (o.set === undefined ? '-' : names(o.set).join(',')); }
    // a rigid gear piece: its mesh in metres under a node, scaled to the node's units
    function piece(B, name, tier, opt) {
      var d = gdata(name); if (!d) return null;
      var G0 = shaped('gear_' + name, d, opt && opt.shape), m = new T.Mesh(G0.g, material('gear_' + name, d, tier, opt));
      m.name = 'afkGear:' + name; m.castShadow = m.receiveShadow = true; m.userData.afkOwn = true;
      B.gear.push(m); B.mats.push(m.material);
      return { m: m, d: d, box: G0.box };
    }
    // the helm on the head: centred on the head's own points (those the head bone carries) at the bind, its width over the head's,
    // its top a little over the crown; the head bone shrunk a little inside it (no ear or nose through the steel)
    // the body's head in the head joint's frame at the bind: the box of the points the head bone carries (null when none)
    function headBox(d, mesh, r) {
      var hi = d.hosts.indexOf('head'); if (hi < 0) return null;
      var g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pa = g.attributes.position, bb = new T.Box3();
      for (var i = 0; i < pa.count; i++) {
        var w = 0; for (var j = 0; j < 4; j++) if (si.getComponent(i, j) === hi) w += sw.getComponent(i, j);
        if (w < 0.6) continue;
        V1.fromBufferAttribute(pa, i); mesh.localToWorld(V1); r.head.worldToLocal(V1); bb.expandByPoint(V1);
      }
      return bb.isEmpty() ? null : bb;
    }
    function wearHelm(B, c, name, tier) {
      var P = piece(B, name, tier); if (!P) return;
      var hi = c.d.hosts.indexOf('head'), hb = c.bones[hi], r = c.r; if (hi < 0) return;
      var bb = headBox(c.d, c.mesh, r);
      if (!bb) return;
      var u = c.unit(r.head), mpu = u / c.k;   // metres per head unit
      var F = fitOf(c.set, 'helm', c.real), hw = (bb.max.x - bb.min.x) * mpu * (HEADW[c.key] || [1])[0], pb = P.box, aw = pb[3] - pb[0], ah = pb[4] - pb[1];
      var s = F.w * hw / aw;
      var cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2 - (HEADW[c.key] || [1, 0])[1] / mpu, top = bb.max.y * mpu + F.top;
      P.m.scale.setScalar(s / mpu);
      P.m.position.set(cx - (pb[0] + pb[3]) / 2 * s / mpu, (top - pb[4] * s) / mpu, cz - (pb[2] + pb[5]) / 2 * s / mpu);
      r.head.add(P.m);
      hb.scale.setScalar(F.shrink); B.headBone = hb;
      tuckHead(B, P.m, { closed: !!F.closed, snout: F.snout, gap: (F.closed ? 0.012 : 0.006) * c.k });
      B.shown.helm = name;
    }
    // the head kept inside what is worn on it: the points the head bone carries that stand out through the helm (or the hat) are drawn
    // in to just under its shell - hair, ears, horns, tusks and a crest too (a copy of the body's points; `obj` null: the body as made).
    // The shell is read as the least distance from its middle by direction; where it has none (an open face, below the rim) the head is
    // left as it is; o { closed: the gaps of a visor closed too, snout: of an open helm, the share left of a muzzle past its brim,
    // gap: the space under the shell in figure units }
    function tuckHead(B, obj, o) {
      var hs = B.headSkin, m = B.mesh; if (!hs) return;
      if (!obj) { if (B.ownGeo) { m.geometry = hs.g; B.ownGeo.dispose(); B.ownGeo = null; } return; }
      o = o || {};
      // the piece's points in the head joint's frame
      var pts = [], M = new T.Matrix4(), mm = new T.Matrix4(), bb = new T.Box3();
      obj.updateWorldMatrix(true, true); M.copy(hs.head.matrixWorld).invert();
      obj.traverse(function (q) {
        if (!q.isMesh) return; mm.multiplyMatrices(M, q.matrixWorld);
        var pa = q.geometry.attributes.position, ix = q.geometry.index, n = ix ? ix.count : pa.count, A = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3();
        for (var i = 0; i + 2 < n; i += 3) {
          var a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c2 = ix ? ix.getX(i + 2) : i + 2;
          A.fromBufferAttribute(pa, a).applyMatrix4(mm); C.fromBufferAttribute(pa, b).applyMatrix4(mm); D.fromBufferAttribute(pa, c2).applyMatrix4(mm);
          bb.expandByPoint(A);
          for (var u = 0; u <= 3; u++) for (var v = 0; v <= 3 - u; v++) { var w = 3 - u - v; pts.push((A.x * u + C.x * v + D.x * w) / 3, (A.y * u + C.y * v + D.y * w) / 3, (A.z * u + C.z * v + D.z * w) / 3); }
        }
      });
      if (!pts.length) return;
      // (the middle: low in a hat, whose crown is the head's top; the middle of a helm)
      var cx = (bb.min.x + bb.max.x) / 2, cy = bb.min.y + (bb.max.y - bb.min.y) * (o.low != null ? o.low : 0.5), cz = (bb.min.z + bb.max.z) / 2;
      var NT = 30, NP = 60, map = new Float32Array(NT * NP).fill(1e9), i, j, k;
      var bin = function (x, y, z, r) { var t = Math.min(NT - 1, Math.floor(Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI * NT)), p = Math.floor((Math.atan2(x, z) / Math.PI + 1) / 2 * NP) % NP; return t * NP + p; };
      for (i = 0; i < pts.length; i += 3) { var x = pts[i] - cx, y = pts[i + 1] - cy, z = pts[i + 2] - cz, r = Math.hypot(x, y, z); if (r < 1e-6) continue; var b0 = bin(x, y, z, r); if (r < map[b0]) map[b0] = r; }
      for (k = 0; k < (o.closed ? 4 : 1); k++) {   // (gaps between points, a visor's slits: from the bins beside them)
        var m2 = map.slice();
        for (i = 1; i < NT - 1; i++) for (j = 0; j < NP; j++) { var q0 = i * NP + j; if (map[q0] < 1e8) continue; var l = map[i * NP + (j + 1) % NP], rr = map[i * NP + (j + NP - 1) % NP], up = map[q0 - NP], dn = map[q0 + NP];
          if (o.closed ? ((l < 1e8) + (rr < 1e8) + (up < 1e8) + (dn < 1e8) >= 2) : ((l < 1e8 && rr < 1e8) || (up < 1e8 && dn < 1e8))) m2[q0] = Math.min(l, rr, up, dn); }
        map = m2;
      }
      var g = m.geometry, P0 = hs.g.attributes.position, P = new Float32Array(P0.array), sk = hs.shrink(), H0 = hs.toHead, Hi = new T.Matrix4().copy(H0).invert(), n1 = 0;
      hs.w.forEach(function (e) {
        // (where the point stands with the head bone drawn small: its other bones, the neck's, are not)
        var sf = e[1] * sk + 1 - e[1], mv = Math.min(1, e[1] / 0.35);
        V1.fromBufferAttribute(P0, e[0]).applyMatrix4(H0).multiplyScalar(sf);
        var x = V1.x - cx, y = V1.y - cy, z = V1.z - cz, r = Math.hypot(x, y, z), was = V2.copy(V1);
        if (r < 1e-6) return;
        var lim = map[bin(x, y, z, r)];
        if (lim < 1e8 && r > lim - o.gap) { var f = Math.max(0.2 * r, lim - o.gap) / r; V1.set(cx + x * f, cy + y * f, cz + z * f); }
        else if (o.snout != null && V1.z > bb.max.z) V1.z = bb.max.z + (V1.z - bb.max.z) * o.snout;
        if (V1.equals(was)) return;
        n1++; V1.multiplyScalar(1 / sf).applyMatrix4(Hi);
        for (var c3 = 0; c3 < 3; c3++) P[e[0] * 3 + c3] += (V1.getComponent(c3) - P[e[0] * 3 + c3]) * mv;
      });
      B.tucked = n1;
      var ng = new T.BufferGeometry(); for (k in hs.g.attributes) if (k !== 'position') ng.setAttribute(k, hs.g.attributes[k]);
      ng.setAttribute('position', new T.BufferAttribute(P, 3)); ng.setIndex(hs.g.index); ng.boundingBox = hs.g.boundingBox; ng.boundingSphere = hs.g.boundingSphere;
      if (B.ownGeo) B.ownGeo.dispose();
      B.ownGeo = m.geometry = ng;
    }
    // the weapon or shield art in DC3D's own frame for it (its meshes hidden): the sword's blade up the frame's +Y with its grip in
    // the body's fist; the shield's face out (the frame's -Y) and its height along +Z, centred where DC3D's shield is; an off-hand
    // blade (the Rogue's: DC3D's offWpn, a second weapon in the left hand) as the weapon, in the left fist
    function holdIn(B, c, name, node, kind, tier) {
      var Fw = fitOf(c.set, kind, c.real), P = piece(B, name, tier, Fw.shape || Fw.glow ? { shape: Fw.shape, glow: Fw.glow, glowLo: Fw.glowLo, glowHi: Fw.glowHi } : null); if (!P) return false;
      var u = c.unit(node), mpu = u / c.k, pb = P.box;
      if (kind === 'weapon' || kind === 'offhand') {
        var len = clampLen(Fw, c.k), s = len / (pb[4] - pb[1]);
        P.m.scale.setScalar(s / mpu); if (Fw.rot) P.m.rotation.y = Fw.rot;
        // the fist: the body's hand point in the weapon's frame (both ride the hand), kept on the blade's line
        var fist = node.worldToLocal(c.fo.localToWorld(V1.copy(kind === 'offhand' ? c.J.handL : c.J.handR)));
        P.m.position.set(0, Math.max(-0.2 / mpu, Math.min(0.1 / mpu, fist.y)) - (Fw.foot && len < Fw.len ? (Fw.foot + Fw.grip) - Fw.foot * len / Fw.len : Fw.grip * len / Fw.len) / mpu, 0);   // (foot: how far the art goes on below its origin - a staff cut to `max` still stands with its foot by the ground)
        if (kind === 'weapon' && Fw.ember) B.ember = { m: P.m, at: Fw.ember };
        if (kind === 'weapon' && Fw.two) B.haft = { node: node, y: P.m.position.y + (Fw.grip * s - (typeof Fw.two === 'number' ? Fw.two : 0.16)) / mpu, fist: P.m.position.y + Fw.grip * s / mpu };
      } else {
        var bb = new T.Box3(), inv = new T.Matrix4().copy(node.matrixWorld).invert(), tb = new T.Box3(), mm = new T.Matrix4();
        node.traverse(function (m) { if (m.isMesh && m.geometry && !m.userData.afkOwn) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); tb.copy(m.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, m.matrixWorld)); bb.union(tb); } });
        var s2 = Fw.h / (pb[4] - pb[1]);
        P.m.scale.setScalar(s2 / mpu); P.m.rotation.set(Math.PI / 2, 0, 0);
        var cz = bb.isEmpty() ? 0 : (bb.min.z + bb.max.z) / 2, back = bb.isEmpty() ? 0 : bb.max.y;
        // (art y -> frame z, art z -> frame -y: the art's back (its least z) against DC3D's shield's back)
        P.m.position.set(-(pb[0] + pb[3]) / 2 * s2 / mpu, back + pb[2] * s2 / mpu, cz - (pb[1] + pb[4]) / 2 * s2 / mpu);
      }
      node.add(P.m);
      B.shown[kind] = name;
      return true;
    }
    // the bow: the art in DC3D's bow frame (its arc: the bow along +Y, bulging toward +X, the grip at the origin) in place of DC3D's
    // limbs, bent a little (a strung longbow's brace, more as it is drawn: its own copy of the points); DC3D's own string halves and
    // arrow kept, spanned between the art's nocks (DC3D reads the tips from rig._bw, set here; its resting string moved to match)
    function holdBow(B, c, name, tier) {
      var r = c.r, piv = r.bowPiv, arc = piv.getObjectByName('bowArc'), g = arc && arc.parent, d = gdata(name); if (!arc || !d) return false;
      var R = g.userData.bowR || 0.9, A = g.userData.bowA || 0.75, F = fitOf(c.set, 'bow');
      var g0 = geo('gear_' + name, d, 1, false), geom = g0.clone(), pa = geom.attributes.position, n = pa.count, P = new Float32Array(n * 3), i;
      // the tips (the top and bottom 2% of the points) and the grip (the middle 6%), metres
      var y0 = 1e9, y1 = -1e9; for (i = 0; i < n; i++) { y0 = Math.min(y0, pa.getY(i)); y1 = Math.max(y1, pa.getY(i)); }
      var h = y1 - y0, acc = function (lo, hi) { var x = 0, z = 0, m = 0; for (var j = 0; j < n; j++) { var y = pa.getY(j); if (y >= lo && y <= hi) { x += pa.getX(j); z += pa.getZ(j); m++; } } return m ? [x / m, z / m] : [0, 0]; };
      var tt = acc(y1 - 0.02 * h, y1), tb = acc(y0, y0 + 0.02 * h), ym = (y0 + y1) / 2, gm = acc(ym - 0.03 * h, ym + 0.03 * h);
      var bx = gm[0] - (tt[0] + tb[0]) / 2, bz = gm[1] - (tt[1] + tb[1]) / 2, bl = Math.hypot(bx, bz), co = bl > 1e-4 ? bx / bl : 1, si = bl > 1e-4 ? bz / bl : 0;
      // into arc units: turned so the belly bulges toward +X, the grip on the origin, nock to nock F.len metres
      var u = c.unit(arc), s = F.len * c.k / u / h;
      for (i = 0; i < n; i++) {
        var x = pa.getX(i) - gm[0], z = pa.getZ(i) - gm[1];
        P[i * 3] = (x * co + z * si) * s; P[i * 3 + 1] = (pa.getY(i) - ym) * s; P[i * 3 + 2] = (-x * si + z * co) * s;
      }
      var tx = 0, tz = 0; [tt, tb].forEach(function (t) { var x = t[0] - gm[0], z = t[1] - gm[1]; tx += (x * co + z * si) * s / 2; tz += (-x * si + z * co) * s / 2; });
      var hy = h * s / 2, L = 2 * hy;
      geom.setAttribute('position', new T.BufferAttribute(P.slice(), 3));
      var m = new T.Mesh(geom, material('gear_' + name, d, tier, { noTint: true }));
      m.name = 'afkGear:' + name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.afkOwn = true;
      arc.add(m); B.gear.push(m); B.mats.push(m.material);
      // DC3D's limbs out of sight (its string halves, resting string and arrow are groups of their own and stay)
      arc.children.forEach(function (ch) { if (ch.isMesh && ch !== m) { ch.layers.set(HIDE_LAYER); ch.userData.afkHid = true; } });
      var str = arc.getObjectByName('bowStr');
      var bw = { piv: piv, arc: arc, str: str, top: arc.getObjectByName('bowTop'), bot: arc.getObjectByName('bowBot'), arrow: arc.getObjectByName('bowArrow'), R: R, A: A,
        rest: new T.Vector3(), tipT: new T.Vector3(), tipB: new T.Vector3() };
      r._bw = bw;
      B.bow = { m: m, P: P, pos: geom.attributes.position, hy: hy, L: L, tx: tx, tz: tz, brace: F.brace, flex: F.flex, bw: bw, str: str, sx0: R * Math.cos(A) - R, slen: 2 * R * Math.sin(A), k: -1 };
      bowFlex(B, 0); geom.computeBoundingBox(); geom.computeBoundingSphere();   // (in the arc's units: DC3D's drop reads the box)
      B.shown.bow = name;
      return true;
    }
    // the stave bent by its brace (a parabola: the tips back by brace x length) and more as the string is drawn (drawK 0..1)
    function bowFlex(B, k) {
      var W = B.bow; if (!W || Math.abs(k - W.k) < 0.01) return;
      W.k = k;
      var dep = W.L * W.brace * (1 + W.flex * k), P = W.P, a = W.pos.array, hy = W.hy;
      for (var i = 0; i < a.length; i += 3) { var t = P[i + 1] / hy; a[i] = P[i] - dep * t * t; a[i + 1] = P[i + 1]; a[i + 2] = P[i + 2]; }
      W.pos.needsUpdate = true;
      var xs = W.tx - dep;
      W.bw.tipT.set(xs, hy, W.tz); W.bw.tipB.set(xs, -hy, W.tz); W.bw.rest.set(xs, 0, W.tz);
      if (W.str) { W.str.position.set(xs - W.sx0, 0, W.tz); W.str.scale.set(1, W.L / W.slen, 1); }
    }
    // the quiver on DC3D's quiver frame (slung on the back from the left hip to the right shoulder: +Y up its length from the
    // bottom, +Z toward the body): its tooled face out, pushed back until it clears the body's back (and a hood worn down)
    function wearQuiver(B, c, name, tier) {
      var P = piece(B, name, tier, { noTint: true }); if (!P) return false;
      var node = c.r.quiver, F = fitOf(c.set, 'quiver'), pb = P.box, h = pb[4] - pb[1], s = F.h / h, npm = c.k / c.unit(node);   // (node units a metre)
      P.m.rotation.y = Math.PI;
      P.m.scale.setScalar(s * npm);
      // the tube's own middle and depth (its lower half: the arrows above fan out and lean)
      var ga = P.m.geometry.attributes.position, tx0 = 1e9, tx1 = -1e9, tz0 = 1e9, tz1 = -1e9, ymid = pb[1] + 0.5 * h;
      for (var t = 0; t < ga.count; t++) { if (ga.getY(t) > ymid) continue; var gx = ga.getX(t), gz = ga.getZ(t); tx0 = Math.min(tx0, gx); tx1 = Math.max(tx1, gx); tz0 = Math.min(tz0, gz); tz1 = Math.max(tz1, gz); }
      if (tx0 > tx1) { tx0 = pb[0]; tx1 = pb[3]; tz0 = pb[2]; tz1 = pb[5]; }
      var cx = (tx0 + tx1) / 2, cz = (tz0 + tz1) / 2, rq = (tz1 - tz0) / 2 * s * npm;
      P.m.position.set(cx * s * npm, -pb[1] * s * npm - 0.05 * F.h * npm, cz * s * npm);   // (turned: x and z mirrored)
      // the body's back within the quiver's reach, in the quiver's frame (the body as bound: the A-pose)
      // the body's back within the quiver's reach, in the quiver's frame (the body as bound: the A-pose), in a low band (the hip and
      // the small of the back) and a high one (the shoulder blade); the few points furthest out (a braid, a hood's fold) left out
      var bg = c.mesh.geometry.attributes.position, top = F.h * npm, fo = c.fo, lo = [], hi = [];
      node.updateWorldMatrix(true, false); var M = new T.Matrix4().copy(node.matrixWorld).invert().multiply(fo.matrixWorld);
      for (var i = 0; i < bg.count; i++) {
        V1.fromBufferAttribute(bg, i).applyMatrix4(M);
        if (Math.abs(V1.x) > rq * 1.5) continue;
        if (V1.y >= 0 && V1.y < top * 0.3) lo.push(V1.z); else if (V1.y >= top * 0.42 && V1.y < top * 0.72) hi.push(V1.z);
      }
      var back = function (a) { if (a.length < 12) return null; a.sort(function (p, q) { return p - q; }); return a[Math.floor(a.length * 0.06)]; };
      var zl = back(lo), zh = back(hi), gap = F.gap * npm, yl = top * 0.15, yh = top * 0.57;
      if (zl == null) zl = zh; if (zh == null) zh = zl;
      // a tilt group: the quiver's line laid against both bands (its axis rq + gap off the back at each)
      var G = new T.Group(); G.name = 'afkQuiverTilt';
      if (zl != null) { var tn = Math.max(-0.5, Math.min(0.5, (zh - zl) / (yh - yl))); G.rotation.x = Math.atan(tn); G.position.z = zl - rq - gap - yl * tn; }
      G.add(P.m); node.add(G); B.gear.push(G);
      B.shown.quiver = name;
      return true;
    }
    // a closed book in the off hand (in place of DC3D's tome, open or shut): a child of the left hand, its middle at FIT.book.pos
    // from the fist, turned by FIT.book.rot (the art: its height up +Y, its front cover toward +Z), so it goes wherever the arm does
    function holdBook(B, c, name, tier) {
      var hand = c.Al.hand, P = piece(B, name, tier); if (!P) return false;
      var F = fitOf(c.set, 'book'), pb = P.box, s = F.h / (pb[4] - pb[1]), mpu = c.unit(hand) / c.k;
      var G = new T.Group(); G.name = 'afkBookHold';
      var gy = (c.r.afkGripY && c.r.afkGripY[1]) || -0.06 / mpu;
      G.position.set(F.pos[0] / mpu, gy + F.pos[1] / mpu, F.pos[2] / mpu); G.rotation.set(F.rot[0], F.rot[1], F.rot[2]);
      P.m.scale.setScalar(s / mpu); P.m.position.set(-(pb[0] + pb[3]) / 2 * s / mpu, -(pb[1] + pb[4]) / 2 * s / mpu, -(pb[2] + pb[5]) / 2 * s / mpu);
      G.add(P.m); hand.add(G); B.gear.push(G); B.book = G;
      B.shown.book = name;
      return true;
    }
    // a censer on its chain from the off hand: the art (its ring at the origin, hanging down -Y) in a pivot at the fist that hangs and
    // swings as a weight on a chain does, worked out in the world: whatever the arm does it hangs under the hand and trails it
    function holdCenser(B, c, name, tier) {
      var F = fitOf(c.set, 'censer', c.real), hand = c.Al.hand, P = piece(B, name, tier, F.glow ? { glow: F.glow, glowLo: F.glowLo, glowHi: F.glowHi } : null); if (!P) return false;
      var pb = P.box, len = clampLen(F, c.k), s = len / (pb[4] - pb[1]), mpu = c.unit(hand) / c.k;
      var G = new T.Group(); G.name = 'afkCenserPivot';
      G.position.set(0, (c.r.afkGripY && c.r.afkGripY[1]) || -0.06 / mpu, 0);
      P.m.scale.setScalar(s / mpu); P.m.position.set(-(pb[0] + pb[3]) / 2 * s / mpu, -pb[4] * s / mpu, -(pb[2] + pb[5]) / 2 * s / mpu);
      G.add(P.m); hand.add(G); B.gear.push(G);
      c.fo.getWorldScale(V2);
      // (its outline, for the floor: the points furthest out in 60 directions, world units from the ring)
      var wk = c.k * V2.x, pa = P.m.geometry.attributes.position, hull = [], rad = 0;
      for (var i = 0; i < 60; i++) {
        var dy = 1 - 2 * (i + 0.5) / 60, dr = Math.sqrt(1 - dy * dy), an = i * 2.39996, best = -1e9, bi = 0;
        for (var j = 0; j < pa.count; j += 2) { var dt0 = pa.getX(j) * dr * Math.cos(an) + pa.getY(j) * dy + pa.getZ(j) * dr * Math.sin(an); if (dt0 > best) { best = dt0; bi = j; } }
        hull.push(new T.Vector3((pa.getX(bi) - (pb[0] + pb[3]) / 2) * s * wk, (pa.getY(bi) - pb[4]) * s * wk, (pa.getZ(bi) - (pb[2] + pb[5]) / 2) * s * wk));
      }
      rad = Math.max(pb[3] - pb[0], pb[5] - pb[2]) / 2 * s * wk;
      B.censer = { g: G, F: F, y0: G.position.y, len: len * wk, com: 0.72 * len * wk, rad: rad, hull: hull, el: c.Al.el, p: null, v: new T.Vector3(), piv: null, t: null, fo: c.fo,
        glow: P.m.material.userData.glow, glow0: F.glow, lamp: !!F.lamp, flick: 1 };
      B.shown.censer = name;
      return true;
    }
    var CQ = new T.Quaternion(), CR = new T.Quaternion(), CU = new T.Vector3(0, -1, 0), CP = new T.Vector3(), CA = new T.Vector3(), CB = new T.Vector3(), CD = new T.Vector3(), CE = new T.Vector3(), CV = new T.Vector3();
    // the lowest point of the censer hung from the ring at height y along the unit direction d (the figure's heading kept)
    function censerLow(C, d, y) { CR.setFromUnitVectors(CU, d).multiply(C.head); var lo = 1e9; for (var i = 0; i < C.hull.length; i++) lo = Math.min(lo, CV.copy(C.hull[i]).applyQuaternion(CR).y); return y + lo; }
    function swingCenser(B, dt, floorY) {
      var C = B.censer; if (!C) return;
      var G = C.g, par = G.parent; G.position.y = C.y0; par.updateWorldMatrix(true, false);
      G.getWorldPosition(CP);
      C.head = C.head || new T.Quaternion(); C.fo.getWorldQuaternion(C.head);
      if (!C.piv || !C.p || C.piv.distanceTo(CP) > 0.6) { C.piv = (C.piv || new T.Vector3()).copy(CP); C.p = (C.p || new T.Vector3()).copy(CP); C.p.y -= C.com; C.v.set(0, 0, 0); C.dir = null; }
      dt = Math.min(dt || 0, 0.05);
      var lying = floorY != null && CP.y - floorY < C.len + 0.25 * C.rad;
      if (dt > 0) {
        var n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n, damp = Math.exp(-C.F.d * h), cl = Math.cos(C.F.lean), sl = Math.sin(C.F.lean);
        C.el.getWorldPosition(CE);
        for (var i = 1; i <= n; i++) {
          CA.lerpVectors(C.piv, CP, i / n); CB.copy(C.p);
          C.v.y -= 9.8 * UPM * h; C.v.multiplyScalar(damp); C.p.addScaledVector(C.v, h);
          // (clear of the forearm above it: a raised arm's chain hangs beside it, not through it)
          CD.subVectors(CE, CA); var ll = CD.lengthSq(), u = ll > 0 ? Math.max(0, Math.min(1, CV.subVectors(C.p, CA).dot(CD) / ll)) : 0;
          CV.copy(CA).addScaledVector(CD, u); CD.subVectors(C.p, CV); CD.y = 0; var gap = C.rad + 0.035, dd = CD.length();
          if (u > 0.15 && Math.abs(C.p.y - CV.y) < gap && dd < gap) { if (dd < 1e-4) CD.set(1, 0, 0).applyQuaternion(C.head); C.p.addScaledVector(CD.normalize(), gap - dd); }
          // the chain: a fixed length, and no further from hanging than `lean` (it is heavy: a snap of the arm only drags it along)
          CD.subVectors(C.p, CA); if (CD.lengthSq() < 1e-10) CD.set(0, -1, 0); CD.normalize();
          if (!lying && CD.y > -cl) { var hz = Math.hypot(CD.x, CD.z) || 1; CD.set(CD.x / hz * sl, -cl, CD.z / hz * sl); }
          C.p.copy(CA).addScaledVector(CD, C.com);
          C.v.subVectors(C.p, CB).multiplyScalar(1 / h).clampLength(0, 4 * UPM);
        }
      }
      C.piv.copy(CP);
      CD.subVectors(C.p, CP).normalize();
      // (heavy: it never turns faster than about 5 radians a second - a push off the forearm or the end of its swing would jerk it)
      if (dt > 0 && C.dir) { var tn = C.dir.angleTo(CD), mx = 5 * dt; if (tn > mx) { CD.lerpVectors(C.dir, CD, mx / tn).normalize(); C.p.copy(CP).addScaledVector(CD, C.com); C.v.multiplyScalar(0.8); } }
      C.dir = (C.dir || new T.Vector3()).copy(CD);
      // (the fist nearer the floor than the chain is long - a body lying after its death fall: the censer lies along the floor, tipped the
      // way it fell, none of it under it; on a fist lower than its own thickness the ring is drawn up by what is left)
      var up = 0;
      if (floorY != null && censerLow(C, CD, CP.y) < floorY + 0.002) {
        CB.set(CD.x, 0, CD.z); if (CB.lengthSq() < 1e-4) { CB.subVectors(CP, B.e.rig.torso.getWorldPosition(CV)); CB.y = 0; if (CB.lengthSq() < 1e-6) CB.set(1, 0, 0); } CB.normalize();
        var a0 = Math.acos(Math.max(-1, Math.min(1, -CD.y))), a1 = 1.75, at = function (a) { return CD.set(CB.x * Math.sin(a), -Math.cos(a), CB.z * Math.sin(a)); };
        if (censerLow(C, at(a1), CP.y) < floorY + 0.002) {   // (not even tipped up: the flattest rest, lifted)
          var bA = a0, bL = -1e9; for (var q = 0; q <= 16; q++) { var aq = a0 + (a1 - a0) * q / 16, lq = censerLow(C, at(aq), CP.y); if (lq > bL + 1e-4) { bL = lq; bA = aq; } }
          a1 = bA; up = floorY + 0.002 - bL;
        } else for (var b = 0; b < 14; b++) { var am = (a0 + a1) / 2; if (censerLow(C, at(am), CP.y) < floorY + 0.002) a0 = am; else a1 = am; }
        at(a1); C.p.copy(CP).addScaledVector(CD, C.com); C.v.multiplyScalar(0.6);
      }
      if (up > 0) { CV.copy(CP); CV.y += up; G.position.copy(par.worldToLocal(CV)); } else { G.position.x = 0; G.position.z = 0; }
      CR.setFromUnitVectors(CU, CD).multiply(C.head);
      par.getWorldQuaternion(CQ).invert(); G.quaternion.copy(CQ).multiply(CR); G.updateMatrixWorld(true);
    }
    // where a lantern's flame is and how bright (0..1) at this moment: scene3d's lantern light follows it; false when there is none
    function lamp(fig, out) {
      var B = fig && !fig.dead && fig.afkBody, C = B && B.censer; if (!C || !C.lamp || !C.p || fig.h.state === 'gone' || !C.g.visible) return 0;
      out.copy(C.p); return C.flick;
    }
    // the ember stone of a staff (its fit's `ember`, in the art's frame), world; false when this figure holds none
    function ember(fig, out) {
      var B = fig && !fig.dead && fig.afkBody, E = B && B.ember; if (!E) return false;
      E.m.updateWorldMatrix(true, false); out.set(E.at[0], E.at[1], E.at[2]).applyMatrix4(E.m.matrixWorld); return true;
    }
    // a long skirt's swing: the body's cloth below the waist (the points the hips carry there) given to four panels hung at the waist -
    // front, back and the two sides, blended round - each a damped pendulum that opens outward only: with the thigh behind it (so a
    // knee lifts its own side of the coat and does not come through it) and with the hips' own motion, and falls back late
    function skirt(B, c) {
      var g = c.mesh.geometry, pa = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, hosts = c.d.hosts, hh = hosts.indexOf('hips'), n = pa.count, k = c.k;
      var yT = c.J.hips.y - 0.0 * k, list = [], yL = 1e9, i, j;
      for (i = 0; i < n; i++) {
        var w = 0; for (j = 0; j < 4; j++) if (si.getComponent(i, j) === hh) w += sw.getComponent(i, j);
        if (w < 0.55 || pa.getY(i) > yT) continue;
        list.push([i, w]); yL = Math.min(yL, pa.getY(i));
      }
      if (list.length < 200 || yT - yL < 0.15 * k) return;
      var N = new Uint16Array(n * 4), Wt = new Float32Array(n * 4), nb = c.mesh.skeleton.bones.length;
      for (i = 0; i < n * 4; i++) { N[i] = si.array[i]; Wt[i] = sw.array[i] / 255; }
      list.forEach(function (e) {
        var v = e[0], u = Math.min(1, (yT - pa.getY(v)) / (0.45 * (yT - yL))), r0 = u * u * (3 - 2 * u), bi = -1, bw = 0;
        for (var j = 0; j < 4; j++) { var h = si.getComponent(v, j); if (h !== hh && sw.getComponent(v, j) > bw) { bw = sw.getComponent(v, j); bi = h; } }
        var a = Math.atan2(pa.getX(v), pa.getZ(v) - c.J.hips.z), cz = Math.cos(a), sx = Math.sin(a), H = 1 - bw;
        N[v * 4] = hh; Wt[v * 4] = H * (1 - r0); N[v * 4 + 1] = bi < 0 ? hh : bi; Wt[v * 4 + 1] = bw * (1 - r0);   // (no thigh in the hem: points of the two legs side by side tore the cloth to spikes when they lay apart)
        N[v * 4 + 2] = nb + (cz >= 0 ? 0 : 1); Wt[v * 4 + 2] = r0 * cz * cz; N[v * 4 + 3] = nb + (sx >= 0 ? 2 : 3); Wt[v * 4 + 3] = r0 * sx * sx;
      });
      var ng = new T.BufferGeometry(); for (var kk in g.attributes) ng.setAttribute(kk, g.attributes[kk]);
      ng.setAttribute('skinIndex', new T.BufferAttribute(N, 4)); ng.setAttribute('skinWeight', new T.BufferAttribute(Wt, 4)); ng.setIndex(g.index); ng.boundingBox = g.boundingBox; ng.boundingSphere = g.boundingSphere;
      var hips = c.r.hips, mk = function (x, z) { var b = new T.Bone(); b.name = 'afkSkirt'; hips.add(b); b.position.copy(hips.worldToLocal(c.fo.localToWorld(V1.set(x * k, yT, c.J.hips.z + z * k)))); b.updateMatrixWorld(true); return b; };
      var bs = [mk(0, 0.09), mk(0, -0.09), mk(0.13, 0), mk(-0.13, 0)];
      var all = c.mesh.skeleton.bones.concat(bs); c.mesh.geometry = ng; c.mesh.bind(new T.Skeleton(all), c.mesh.matrixWorld);
      B.skirt = { b: bs, a: [0, 0, 0, 0], v: [0, 0, 0, 0], hips: hips, legs: [[c.Lr.hip, c.Lr.knee], [c.Ll.hip, c.Ll.knee]], rest: null, last: null, vel: null, acc: new T.Vector3(), t: null, geo: ng, n: list.length };
      if (B.headSkin) B.headSkin.g = ng;
    }
    var SG = new T.Vector3(), SV = new T.Vector3(), SW = new T.Vector3();
    function swingSkirt(B, dt, t, st) {
      var C = B.skirt; if (!C || !(dt > 0)) return;
      dt = Math.min(dt, 0.05);
      var H = C.hips; H.updateWorldMatrix(true, false); H.getWorldPosition(SV);
      if (C.last) { SW.subVectors(SV, C.last).multiplyScalar(1 / dt); if (C.vel) { SG.subVectors(SW, C.vel).multiplyScalar(1 / dt).clampLength(0, 8 * UPM); C.acc.lerp(SG, Math.min(1, dt / 0.08)); } (C.vel = C.vel || new T.Vector3()).copy(SW); }
      (C.last = C.last || new T.Vector3()).copy(SV);
      SG.set(0, -9.8 * UPM, 0).addScaledVector(C.acc, -0.8); H.getWorldQuaternion(CQ).invert(); SG.applyQuaternion(CQ);
      var gz = Math.atan2(SG.z, Math.max(0.2 * UPM * 9.8, -SG.y)), gx = Math.atan2(SG.x, Math.max(0.2 * UPM * 9.8, -SG.y)), leg = [0, 0, 0, 0];
      // the thighs in the hips' frame against how they hang at rest: forward, back, out
      for (var l = 0; l < 2; l++) {
        C.legs[l][0].getWorldPosition(SV); C.legs[l][1].getWorldPosition(SW); SW.sub(SV).applyQuaternion(CQ);
        var f = Math.atan2(SW.z, Math.max(1e-3, -SW.y)), o = Math.atan2(SW.x, Math.max(1e-3, -SW.y)) * (l ? 1 : -1);
        leg[0] = Math.max(leg[0], f * 0.75); leg[1] = Math.max(leg[1], -f * 0.75); leg[2 + (l ? 0 : 1)] = Math.max(0, (o - 0.12) * 0.7);
      }
      // (fallen: the cloth lies with the body, only a drawn-up knee still lifts it a little)
      if (DOWN[st]) { gz = gx = 0; leg = leg.map(function (a) { return Math.min(0.3, a * 0.4); }); }
      var air = DOWN[st] ? 0 : 0.018 * Math.sin(t * 1.9) + 0.012 * Math.sin(t * 3.1 + 1), tg = [gz * 0.7 + air, -gz * 0.7 - air * 0.6, gx * 0.6 + air * 0.7, -gx * 0.6 + air * 0.5];
      for (var i = 0; i < 4; i++) {
        var lo = Math.min(0.9, leg[i]), want = Math.max(lo, Math.max(-0.05, Math.min(0.4, tg[i])));
        C.v[i] += (55 * (want - C.a[i]) - 6.5 * C.v[i]) * dt; C.a[i] += C.v[i] * dt;
        if (C.a[i] < lo * 0.8 - 0.05) { C.a[i] = lo * 0.8 - 0.05; if (C.v[i] < 0) C.v[i] = 0; }
        if (C.a[i] > 0.95) { C.a[i] = 0.95; C.v[i] = 0; }
      }
      // (outward: the front's hem forward, the back's back, the left's to +x, the right's to -x)
      C.b[0].rotation.x = -C.a[0]; C.b[1].rotation.x = C.a[1]; C.b[2].rotation.z = C.a[2]; C.b[3].rotation.z = -C.a[3];
    }
    // the cape: a skinned sheet with a fixed yoke and two pendulum bones, hung from behind the neck; at the bind it is pushed back
    // band by band until it clears the body's back (and stays out once out: it falls straight from the shoulder blades and seat)
    function wearCape(B, c, name) {
      var d = gdata(name); if (!d) return;
      var r = c.r, k = c.k, J = c.J, g0 = geo('gear_' + name, d, 1, false), g = g0.clone(), pa = g.attributes.position, pb = d.box;
      var Fc = fitOf(c.set, 'cape'), shW = J.shR.distanceTo(J.shL) / k, len = (J.neck.y / k) - Fc.hem, aw = pb[3] - pb[0], ah = pb[4] - pb[1];
      var sx = Fc.w * shW / aw, sy = len / ah, sz = (sx + sy) / 2;
      var root = new T.Vector3(0, J.neck.y / k + 0.01, J.neck.z / k - 0.035);   // the collar, metres in the figure's frame
      var n = pa.count, P = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { P[i * 3] = pa.getX(i) * sx; P[i * 3 + 1] = pa.getY(i) * sy + root.y; P[i * 3 + 2] = pa.getZ(i) * sz + root.z; }
      // the body's back by 2 cm bands (its points within the cape's width, not the arms), metres
      var bg = c.mesh.geometry, bp = bg.attributes.position, bs = bg.attributes.skinIndex, bw = bg.attributes.skinWeight, hosts = c.d.hosts;
      var armIdx = {}; ['sh-1', 'el-1', 'hand-1', 'sh1', 'el1', 'hand1'].forEach(function (nm) { armIdx[hosts.indexOf(nm)] = true; });
      var NB = 100, back = new Float32Array(NB).fill(1e9), half = aw * sx / 2;
      for (var v = 0; v < bp.count; v++) {
        var arm = 0; for (var j = 0; j < 4; j++) if (armIdx[bs.getComponent(v, j)]) arm += bw.getComponent(v, j);
        if (arm > 0.3) continue;
        var x = bp.getX(v) / k, y = bp.getY(v) / k, z = bp.getZ(v) / k;
        if (Math.abs(x) > half) continue;
        var bi = Math.floor(y / 0.02); if (bi < 0 || bi >= NB) continue;
        if (z < back[bi]) back[bi] = z;
      }
      // the cape's own front-most point by band; the push each band needs, carried down (a cape never comes back in)
      var front = new Float32Array(NB).fill(-1e9);
      for (i = 0; i < n; i++) { var b2 = Math.floor(P[i * 3 + 1] / 0.02); if (b2 >= 0 && b2 < NB && P[i * 3 + 2] > front[b2]) front[b2] = P[i * 3 + 2]; }
      var push = new Float32Array(NB), carry = 0;
      for (var bi2 = NB - 1; bi2 >= 0; bi2--) {
        if (back[bi2] < 1e8 && front[bi2] > -1e8) carry = Math.min(carry, back[bi2] - Fc.gap - front[bi2]);
        push[bi2] = carry;
      }
      var top = 0; for (i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]);
      var L = top - Math.min.apply(null, Array.prototype.filter.call(P, function (q, ii) { return ii % 3 === 1; }));
      // skin: bone 0 the yoke (fixed to the back), 1 the upper half, 2 the lower half
      var si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
      for (i = 0; i < n; i++) {
        var yb = Math.max(0, Math.min(NB - 1, Math.floor(P[i * 3 + 1] / 0.02)));
        P[i * 3 + 2] += push[yb];
        var t = (top - P[i * 3 + 1]) / L;   // 0 at the collar, 1 at the hem
        var w1 = Math.max(0, Math.min(1, (t - 0.08) / 0.16)), w2 = Math.max(0, Math.min(1, (t - 0.42) / 0.2));
        si[i * 4] = 0; si[i * 4 + 1] = 1; si[i * 4 + 2] = 2; sw[i * 4] = 1 - w1; sw[i * 4 + 1] = w1 * (1 - w2); sw[i * 4 + 2] = w1 * w2;
      }
      for (i = 0; i < n * 3; i++) P[i] *= k;
      g.setAttribute('position', new T.BufferAttribute(P, 3));
      g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
      g.computeBoundingBox(); g.computeBoundingSphere();
      // the bones: the yoke at the collar (a child of torsoIn), the upper pendulum at the collar, the lower at 45% down
      var fo = c.fo, ti = r.torsoIn, mk = function (parent, figPt) { var b = new T.Bone(); parent.add(b); b.position.copy(parent.worldToLocal(fo.localToWorld(V1.copy(figPt)))); b.updateMatrixWorld(true); return b; };
      var rootF = root.clone().multiplyScalar(k), midF = new T.Vector3(0, (top - 0.45 * L) * k, root.z * k + push[Math.max(0, Math.floor((top - 0.45 * L) / 0.02))] * k);
      var b0 = mk(ti, rootF), b1 = mk(ti, rootF), b2b = mk(b1, midF);
      var m = new T.SkinnedMesh(g, material('gear_' + name, d, 2, { noTint: true, side: T.DoubleSide, ns: 1 }));
      m.name = 'afkGear:' + name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.afkOwn = true;
      fo.add(m); m.updateMatrixWorld(true); m.bind(new T.Skeleton([b0, b1, b2b]), m.matrixWorld);
      B.gear.push(m); B.mats.push(m.material); B.capeBones = [b0, b1, b2b];
      // the swing's state: angles (x back, z sideways) and their speeds for both halves; the obstacles: thighs, knees, shins, ankles
      // (lengths in the torso's own units, where the swing is worked out; wk: world units a metre, for gravity and the floor)
      var tu = k / c.unit(ti); fo.getWorldScale(V2);
      B.cape = { b1: b1, b2: b2b, L1: 0.45 * L * tu, L2: 0.55 * L * tu, a: [0, 0], va: [0, 0], s: [0, 0], vs: [0, 0], last: null, vel: null, t: null,
        legs: [[c.Lr.hip, c.Lr.knee, c.Lr.ankle], [c.Ll.hip, c.Ll.knee, c.Ll.ankle]], half: half * tu, rad: 0.075 * tu, near: 0.15 * tu, wk: k * V2.x };
      B.shown.cape = name;
    }
    // the cape's swing: each half a damped pendulum toward the felt gravity (gravity less the collar's acceleration), held behind
    // the legs (the least angle that clears each knee, shin and ankle by a limb's radius) and off the ground
    var GW = new T.Vector3(), AL = new T.Vector3(), PT = new T.Vector3(), M4 = new T.Matrix4();
    function swing(B, dt) {
      var C = B.cape; if (!C || !(dt > 0)) return;
      dt = Math.min(dt, 0.05);
      var b1 = C.b1, par = b1.parent; par.updateWorldMatrix(true, false);
      b1.getWorldPosition(PT);
      // the collar's acceleration (world, figure units a second squared), smoothed
      if (C.last) {
        var vx = (PT.x - C.last.x) / dt, vy = (PT.y - C.last.y) / dt, vz = (PT.z - C.last.z) / dt;
        // (smoothed over about 0.1 s and held to 12 m/s2: a clip's snap would throw the cape over the head)
        if (C.vel) { C.acc = C.acc || new T.Vector3(); AL.set((vx - C.vel.x) / dt, (vy - C.vel.y) / dt, (vz - C.vel.z) / dt).clampLength(0, 12 * C.wk); C.acc.lerp(AL, Math.min(1, dt / 0.1)); }
        C.vel = C.vel || new T.Vector3(); C.vel.set(vx, vy, vz);
      }
      C.last = (C.last || new T.Vector3()).copy(PT);
      var gk = 9.8 * C.wk;
      GW.set(0, -gk, 0); if (C.acc) GW.addScaledVector(C.acc, -0.6);
      // into the collar's frame (the torso's)
      par.getWorldQuaternion(Q1); Q1.invert(); AL.copy(GW).applyQuaternion(Q1);
      var target = Math.max(-0.3, Math.min(1.2, Math.atan2(-AL.z, -AL.y))), side = Math.max(-0.5, Math.min(0.5, Math.atan2(AL.x, -AL.y)));
      // the least angle behind the legs: each leg point in the collar's frame
      M4.copy(par.matrixWorld).invert();
      var lo1 = -0.02, lo2 = -0.02, piv = b1.position, L1 = C.L1;
      var mid = V3.set(piv.x, piv.y - L1 * Math.cos(C.a[0]), piv.z - L1 * Math.sin(C.a[0]));
      for (var l = 0; l < 2; l++) {
        var pts = C.legs[l];
        for (var q = 0; q < 5; q++) {
          var A0 = pts[Math.min(2, q >> 1)], A1 = pts[Math.min(2, (q + 1) >> 1)];
          A0.getWorldPosition(V1); A1.getWorldPosition(V2); V1.lerp(V2, (q & 1) ? 0.5 : 0).applyMatrix4(M4);
          if (Math.abs(V1.x - piv.x) > C.half + C.rad) continue;
          var dy = piv.y - V1.y, dz = piv.z - V1.z, dd = Math.hypot(dy, dz);
          // (a point about level with the pivot says nothing: its angle runs off toward 90 degrees as the torso leans)
          if (dd < 1e-4 || dy <= C.near) continue;
          var need = Math.atan2(dz, dy) + Math.asin(Math.min(1, C.rad / dd));
          if (dd <= L1 * 1.05) lo1 = Math.max(lo1, need);
          else {
            // the lower half from its own pivot (the upper half's end)
            var dy2 = mid.y - V1.y, dz2 = mid.z - V1.z, d2 = Math.hypot(dy2, dz2);
            if (q >= 2 && d2 > 1e-4 && dy2 > C.near) lo2 = Math.max(lo2, Math.atan2(dz2, dy2) + Math.asin(Math.min(1, C.rad / d2)));
            lo1 = Math.max(lo1, need - 0.25);
          }
        }
      }
      var K = 70, D = 9;
      for (var h2 = 0; h2 < 2; h2++) {
        var base = h2 ? C.a[0] : 0, tgt = target - base, lo = (h2 ? lo2 - C.a[0] : lo1);
        C.va[h2] += (K * (tgt - C.a[h2]) - D * C.va[h2]) * dt; C.a[h2] += C.va[h2] * dt;
        var mn = Math.max(lo, h2 ? -0.15 : -0.02), mx = h2 ? 0.9 : 1.25;
        if (C.a[h2] < mn) { C.a[h2] = mn; if (C.va[h2] < 0) C.va[h2] = 0; }
        if (C.a[h2] > mx) { C.a[h2] = mx; if (C.va[h2] > 0) C.va[h2] = 0; }
        var stg = (h2 ? 0.5 : 1) * side - (h2 ? C.s[0] * 0.5 : 0);
        C.vs[h2] += (K * 0.6 * (stg - C.s[h2]) - D * C.vs[h2]) * dt; C.s[h2] += C.vs[h2] * dt;
        C.s[h2] = Math.max(-0.3, Math.min(0.3, C.s[h2]));
      }
      C.b1.rotation.set(C.a[0], 0, C.s[0]); C.b2.rotation.set(C.a[1], 0, C.s[1]);
      // off the ground: the hem's end lifted back toward the body while it is under the floor
      for (var it = 0; it < 4; it++) {
        C.b2.updateWorldMatrix(true, false); V1.set(0, -C.L2, 0); C.b2.localToWorld(V1);
        if (V1.y > 0.01 * C.wk) break;
        C.a[0] *= 0.7; C.a[1] *= 0.7; C.b1.rotation.x = C.a[0]; C.b2.rotation.x = C.a[1];
      }
    }
    function freeOwn(B) {
      if (B.ownGeo) { B.ownGeo.dispose(); B.ownGeo = null; }
      if (B.skirt) { B.skirt.geo.dispose(); B.skirt.b.forEach(function (b) { if (b.parent) b.parent.remove(b); }); B.skirt = null; }
    }
    function drop(B) {
      if (!B) return;
      if (B.mesh.parent) B.mesh.parent.remove(B.mesh);
      B.gear.forEach(function (m) { if (m.parent) m.parent.remove(m); if (m.isSkinnedMesh) m.geometry.dispose(); });
      B.mats.forEach(function (m) { m.dispose(); });
      B.bones.concat(B.capeBones || []).forEach(function (b) { if (b.parent) b.parent.remove(b); });
      if (B.e && B.e.holder) B.e.holder.traverse(function (m) { if (m.userData.afkHid) { m.layers.set(0); m.userData.afkHid = false; } if (m.userData.afkUnseen) { m.visible = true; m.userData.afkUnseen = false; } });
      if (B.tomeWas) { B.tomeWas.r.tome = B.tomeWas.tome; B.tomeWas = null; }
      if (B.headBoxOf) { delete B.headBoxOf.afkHeadBox; delete B.headBoxOf.afkTuck; delete B.headBoxOf.afkAnkleY; B.headBoxOf = null; }
      freeOwn(B);
      if (B.twoWas) { var tr = B.twoWas.r; tr.twoHand = B.twoWas.twoHand; tr.grip2 = B.twoWas.grip2; tr.swing = B.twoWas.swing; tr.g2 = null; tr.g2arm = null; B.twoWas = null; }
    }
    function norm(o) {
      if (typeof o === 'number' || o == null) { var t = o || 2; return { chest: t, head: t, weapon: t, offhand: t, helm: false, cape: false }; }
      var n = { chest: o.chest || 2, head: o.head || 2, weapon: o.weapon || 2, offhand: o.offhand || 2, helm: !!o.helm, cape: !!o.cape };
      if (o.set !== undefined) n.set = o.set;
      if (o.rest) n.rest = true;
      return n;
    }
    function set(fig, key, o) { if (!fig) return; fig.bodyKey = key || null; fig.bodyOpt = norm(o); if (key) want(key, fig.bodyOpt.set); }
    function loaded(key, set) {
      if (!data(key)) return false;
      var ns = names(set === undefined ? setOf(key) : set);
      for (var i = 0; i < ns.length; i++) { gdata(ns[i]); if (!gearDone(ns[i])) return false; }
      return true;
    }
    function update(fig, dt, noPose) {
      if (!fig || fig.dead) return;
      var B = fig.afkBody, want_ = fig.bodyKey, E = fig.h.e, opt = fig.bodyOpt || norm(2);
      if (B && (B.key !== want_ || B.sig !== sig(want_, opt) || B.e !== E)) {
        if (B.e === E) drop(B);
        else { if (B.mesh.parent) B.mesh.parent.remove(B.mesh); B.gear.forEach(function (m) { if (m.parent) m.parent.remove(m); }); B.mats.forEach(function (m) { m.dispose(); }); freeOwn(B); }
        B = fig.afkBody = null;
      }
      if (!B && want_ && fig.ready && E && E.rig && loaded(want_, opt.set)) {
        try { B = fig.afkBody = attach(fig, want_, opt); } catch (e) { console.warn('AFKBody: ' + (e && e.stack || e)); fig.bodyKey = null; B = null; }
        if (B) settle();
      }
      if (B) {
        if (!noPose) stance(fig, B, dt);
        if (B.bow) bowFlex(B, (B.bow.bw.piv.userData.drawK) || 0);   // (not from ready(): DC3D has not posed again in between)
        // the hurt: a short warm tint over the colours (the plate and skin keep their light and shade; DC3D's own flash is a
        // white-out on its toon figures, and a glow lit the whole steel body red)
        var fl = Math.min(1, fig.h.flash || 0), f2 = fl * fl;
        for (var i = 0; i < B.mats.length; i++) {
          var mt = B.mats[i];
          mt.color.setRGB(1 + 0.3 * f2, 1 - 0.1 * f2, 1 - 0.2 * f2);
          if (mt.emissive) mt.emissive.setRGB(f2 * 0.035, f2 * 0.01, f2 * 0.003);
        }
        var vis = fig.h.state !== 'gone';
        B.mesh.visible = vis; B.gear.forEach(function (m) { m.visible = vis; });
        if (B.cape) { var t = fig.h.t || 0; swing(B, dt != null ? dt : (B.cape.t == null ? 0 : t - B.cape.t)); B.cape.t = t; }
        if (B.skirt) { var t3 = fig.h.t || 0; swingSkirt(B, dt != null ? dt : (B.skirt.t == null ? 0 : t3 - B.skirt.t), t3, fig.h.state); B.skirt.t = t3; }
        if (B.censer) {
          var t2 = fig.h.t || 0; fig.h.object3D.getWorldPosition(V3); swingCenser(B, dt != null ? dt : (B.censer.t == null ? 0 : t2 - B.censer.t), V3.y); B.censer.t = t2;
          // (a lantern's flame: a soft flicker of its glow on the figure's own clock)
          var gl = B.censer.glow, g0 = B.censer.glow0;
          if (gl && g0) { var fk = 0.9 + 0.07 * Math.sin(t2 * 13.1) + 0.05 * Math.sin(t2 * 7.3 + 1.7) + 0.03 * Math.sin(t2 * 23.9); B.censer.flick = fk; gl.setRGB(g0[0] * fk, g0[1] * fk, g0[2] * fk); }
        }
      }
    }
    // the set's stance (POSE) laid over DC3D's pose of this frame: blended in while the figure idles, walks or flinches (its `idle`),
    // always in a portrait (its `rest`); the weapon arm is the one whose hand holds the weapon (a bow: the left)
    var SQ = new T.Quaternion(), SE = new T.Euler();
    var STANCE_ST = { idle: 1, walk: 1, hurt: 1 }, QR = new T.Quaternion(), QP = new T.Quaternion();
    // a joint turned by Euler angles given in the figure's own frame (x pitch, toward the front for x < 0; y yaw; z roll; y and z
    // mirrored for the right side), about its own pivot: the turn is carried into its parent's frame and laid over its pose
    function turn(fo, j, e, s, w) {
      fo.getWorldQuaternion(QR); j.parent.getWorldQuaternion(QP); QP.premultiply(QR.invert());   // (the parent in the figure's frame)
      SE.set(e[0] * w, -s * e[1] * w, -s * e[2] * w); SQ.setFromEuler(SE);
      SQ.premultiply(QR.copy(QP).invert()).multiply(QP);
      j.quaternion.premultiply(SQ);
    }
    function stance(fig, B, dt) {
      var set = B.set, opt = fig.bodyOpt || {}, P = null, st = fig.h.state, C = set && set.pose && set.pose.cast;
      if (opt.rest) P = (set && set.pose && set.pose.rest) || POSE.rest;
      else if (set && set.pose && set.pose.idle) P = set.pose.idle;
      if (typeof window !== 'undefined' && window.__afkPose && (window.__afkPose.key == null || window.__afkPose.key === B.key)) { P = window.__afkPose[opt.rest ? 'rest' : 'idle'] || P; C = window.__afkPose.cast || C; }
      var r = B.e.rig, arms = r.arms, two = B.haft && r.grip2 && !DOWN[st]; if (!arms || (!P && !C && !two)) { B.pw = 0; return; }
      // (a joint DC3D did not pose again since the last frame - a stopped clock, a skipped update - still carries the last stance:
      // it goes back to DC3D's own pose first, or the stance would pile up frame on frame. And a joint DC3D posed only in part: its
      // swings write the weapon shoulder's x and z and never its y, so the y turn the last stance left there stayed through the whole
      // blow - the two-handed chop came down beside the hip with the off hand off the haft; a turn DC3D left alone goes back to DC3D's)
      var ST = B.stq || (B.stq = []), a, j, c, AX = ['x', 'y', 'z'];
      for (a = 0; a < arms.length; a++) {
        var J3 = [arms[a].sh, arms[a].el, arms[a].hand];
        for (j = 0; j < 3; j++) {
          var q = J3[j].quaternion, e = J3[j].rotation, m = ST[a * 3 + j] || (ST[a * 3 + j] = { base: new T.Quaternion(), set: new T.Quaternion(2, 0, 0, 0), be: [e.x, e.y, e.z], se: null });
          if (q.equals(m.set)) q.copy(m.base);
          else {
            if (m.se) for (c = 0; c < 3; c++) if (e[AX[c]] === m.se[c] && m.se[c] !== m.be[c]) e[AX[c]] = m.be[c];
            m.base.copy(q);
          }
          m.be[0] = e.x; m.be[1] = e.y; m.be[2] = e.z; m.se = null;
        }
      }
      var ease = function (w, on, tau) { var k = dt > 0 ? Math.min(1, dt / tau) : (dt == null ? 1 : 0); return w == null ? (on ? 1 : 0) : w + ((on ? 1 : 0) - w) * k; };
      B.pw = ease(B.pw, !!P && (opt.rest || !!STANCE_ST[st]), st === 'attack' || st === 'cast' ? 0.05 : 0.15); B.cw = ease(B.cw || 0, !!C && st === 'cast', 0.09);
      var w = B.pw, cw = B.cw; if (w < 0.002 && cw < 0.002 && !two) return;
      if (DOWN[st]) return;   // (a fall is DC3D's)
      if (B.wArm == null) {
        B.wArm = 0;
        var hold = r.bowPiv || r.weapon;
        for (var i = 0; i < arms.length; i++) { var n = hold; while (n && n !== arms[i].hand) n = n.parent; if (n) { B.wArm = i; break; } }
      }
      var fo = fig.h.object3D;
      if (P && w >= 0.002) for (a = 0; a < arms.length; a++) {
        var A = arms[a], p = P[a === B.wArm ? 'w' : 'o'], s = A.s || (a ? 1 : -1); if (!p) continue;
        if (p.sh) turn(fo, A.sh, p.sh, s, w);
        if (p.el) A.el.rotation.x = Math.min(0, A.el.rotation.x + p.el * w);
        if (p.hand) turn(fo, A.hand, p.hand, s, w);
      }
      if (P && P.hold && B.haft && w >= 0.002) guard(fo, B, arms[0], P.hold, w);
      if (C && C.book && cw >= 0.002) {
        var L = arms[1], b3 = joints3(L); fistAt(fo, L, C.book.at, RT);
        place(fo, B, L, RT, null, C.book.pole); mix3(L, b3, cw);
      }
      if (two) offHand(fo, B, arms);
      for (a = 0; a < arms.length; a++) [arms[a].sh, arms[a].el, arms[a].hand].forEach(function (Jn, k) { var m2 = ST[a * 3 + k], e2 = Jn.rotation; m2.set.copy(Jn.quaternion); m2.se = [e2.x, e2.y, e2.z]; });
    }
    // ---- an arm put where it should be: two bones to a point, the elbow toward a pole, the hand turned as asked
    var DOWN = { death: 1, dead: 1, fade: 1, gone: 1 };
    var RT = new T.Vector3(), RA = new T.Vector3(), RB = new T.Vector3(), RC = new T.Vector3(), RD = new T.Vector3(), RE = new T.Vector3(), RQ = new T.Quaternion(), RQ2 = new T.Quaternion(), RQ3 = new T.Quaternion(), RM = new T.Matrix4();
    function joints3(A) { return [A.sh.quaternion.clone(), A.el.quaternion.clone(), A.hand.quaternion.clone()]; }
    function mix3(A, b3, w) { if (w > 0.998) return; [A.sh, A.el, A.hand].forEach(function (J, i) { b3[i].slerp(J.quaternion, w); J.quaternion.copy(b3[i]); }); A.sh.updateMatrixWorld(true); }
    // the arm's own lengths: the elbow in the shoulder's frame, the wrist in the elbow's, the fist in the hand's
    function limb(B, A) {
      var L = B.limbs || (B.limbs = {}), k = A.s > 0 ? 1 : 0; if (L[k]) return L[k];
      A.sh.updateWorldMatrix(true, true);
      var E = A.sh.worldToLocal(A.el.getWorldPosition(new T.Vector3())), Wr = A.el.worldToLocal(A.hand.getWorldPosition(new T.Vector3())), gy = B.e.rig.afkGripY;
      return (L[k] = { E: E, W: Wr, fist: new T.Vector3(0, gy ? gy[k] : -0.04, 0), len: E.length() + Wr.length() });
    }
    // a point given from the shoulder in arm lengths (the figure's own frame), world
    function fistAt(fo, A, at, out) {
      fo.getWorldQuaternion(RQ); A.sh.getWorldPosition(RA); A.el.getWorldPosition(RB); A.hand.getWorldPosition(RC);
      return out.set(at[0], at[1], at[2]).multiplyScalar(RA.distanceTo(RB) + RB.distanceTo(RC)).applyQuaternion(RQ).add(RA);
    }
    function twoBone(fo, A, L, wrist, pole) {
      var P = A.sh.parent; P.updateWorldMatrix(true, false); var D = P.worldToLocal(RA.copy(wrist)).sub(A.sh.position), d = D.length(), lo = -2.7, hi = 0;
      var hx = function (ph) { var c = Math.cos(ph), s = Math.sin(ph); return RB.set(L.E.x + L.W.x, L.E.y + L.W.y * c - L.W.z * s, L.E.z + L.W.y * s + L.W.z * c); };
      if (hx(0).length() <= d) lo = 0; else if (hx(-2.7).length() >= d) hi = -2.7;
      else for (var i = 0; i < 16; i++) { var m = (lo + hi) / 2; if (hx(m).length() > d) hi = m; else lo = m; }
      var ph = (lo + hi) / 2; A.el.rotation.set(ph, 0, 0); hx(ph).normalize(); D.normalize();
      A.sh.quaternion.setFromUnitVectors(RB, D);
      // the elbow swung about the line to the wrist toward the pole
      RC.copy(L.E).applyQuaternion(A.sh.quaternion); RC.addScaledVector(D, -RC.dot(D));
      fo.getWorldQuaternion(RQ2); P.getWorldQuaternion(RQ3).invert(); RD.set(pole[0], pole[1], pole[2]).applyQuaternion(RQ2).applyQuaternion(RQ3); RD.addScaledVector(D, -RD.dot(D));
      if (RC.lengthSq() > 1e-8 && RD.lengthSq() > 1e-8) { RC.normalize(); RD.normalize(); var ang = Math.atan2(RB.crossVectors(RC, RD).dot(D), RC.dot(RD)); A.sh.quaternion.premultiply(RQ3.setFromAxisAngle(D, ang)); }
      A.sh.updateMatrixWorld(true);
    }
    // the fist to a world point; handQ(elbow's world turn, out) -> the hand's world turn (null: straight on from the forearm)
    function place(fo, B, A, fistW, handQ, pole) {
      var L = limb(B, A), sc = A.hand.getWorldScale(RE).x, q = new T.Quaternion(), e = new T.Quaternion(), tgt = fistW.clone(), wr = new T.Vector3();
      for (var it = 0; it < 4; it++) {
        A.el.getWorldQuaternion(e); if (handQ) handQ(e, q); else q.copy(e);
        wr.copy(L.fist).multiplyScalar(sc).applyQuaternion(q); wr.subVectors(tgt, wr);
        twoBone(fo, A, L, wr, pole);
        A.el.getWorldQuaternion(e); if (handQ) handQ(e, q); else q.copy(e);
        A.hand.quaternion.copy(e.invert()).multiply(q); A.hand.updateMatrixWorld(true);
      }
      return A.hand.localToWorld(wr.copy(L.fist)).distanceTo(tgt);
    }
    // held no further from the forearm than a wrist turns
    function wrist(e, q, max) { var a = 2 * Math.acos(Math.min(1, Math.abs(e.dot(q)))); if (a > max) { var q1 = e.clone().slerp(q, max / a); q.copy(q1); } return q; }
    // the weapon hand of a two-handed guard: the fist at its point, the haft along `dir`, the edge toward `edge`
    function guard(fo, B, A, H, w) {
      var b3 = joints3(A), node = B.haft.node, rel = new T.Quaternion(), tw = new T.Quaternion();
      A.hand.updateWorldMatrix(true, true);
      A.hand.getWorldQuaternion(rel).invert(); node.getWorldQuaternion(RQ); rel.multiply(RQ).invert();   // (the hand in the weapon's frame)
      fo.getWorldQuaternion(RQ);
      var y = new T.Vector3().fromArray(H.dir).normalize(), x = new T.Vector3().fromArray(H.edge).multiplyScalar(-1); x.addScaledVector(y, -x.dot(y)).normalize();
      tw.setFromRotationMatrix(RM.makeBasis(x, y, new T.Vector3().crossVectors(x, y))).premultiply(RQ).multiply(rel);
      fistAt(fo, A, H.at, RT);
      place(fo, B, A, RT, function (e, q) { return wrist(e, q.copy(tw), 1.35); }, H.pole || [-0.8, -1, -0.3]); mix3(A, b3, w);
    }
    // the off hand of a two-handed weapon closed on the haft below the right, the fist turned to it; drawn up the haft when it is out of
    // the arm's reach (every clip but the fall: DC3D's own reach is for its own weapon's grip)
    function offHand(fo, B, arms) {
      var A = arms[1], node = B.haft.node, k = 0, ax = new T.Vector3(), way = new T.Vector3(), q0 = new T.Quaternion();
      node.updateWorldMatrix(true, false); A.sh.updateWorldMatrix(true, true);
      var top = B.haft.y + (B.haft.fist - B.haft.y) * 0.7, H = B.e.dcH || 0.86;
      // the haft's way in the right hand's frame, mirrored: the way it runs through the left fist
      arms[0].hand.getWorldQuaternion(q0).invert(); node.getWorldQuaternion(RQ); way.set(0, 1, 0).applyQuaternion(RQ); ax.copy(way).applyQuaternion(q0); ax.x = -ax.x;
      var turned = function (e, q) { RC.copy(ax).applyQuaternion(e); q.setFromUnitVectors(RC, way).multiply(e); return wrist(e, q, 1.2); };
      for (k = 0; k <= 6; k++) {
        node.localToWorld(RT.set(0, B.haft.y + (top - B.haft.y) * k / 6, 0));
        B.offErr = place(fo, B, A, RT.clone(), turned, [0.9, -1, -0.2]); if (B.offErr < 0.006 * H) break;
      }
    }
    // resolves when the figure wears its body (or will not) and nothing is loading
    function ready(fig) {
      return new Promise(function (res) {
        var n = 0;
        (function poll() {
          if (!fig || fig.dead || !fig.bodyKey) return res(false);
          update(fig, 0, true);
          if (fig.afkBody && PEND === 0) return res(true);
          var s = ST['hero_' + fig.bodyKey];
          if (s === 'none' || s === 'bad' || ++n > 2000) return res(!!fig.afkBody);   // (60 s: at start every body and set loads at once)
          setTimeout(poll, 30);
        })();
      });
    }
    function detach(fig) { if (fig && fig.afkBody) { drop(fig.afkBody); fig.afkBody = null; } }
    function info(fig) { return fig && fig.afkBody ? fig.afkBody.key : 'dc3d'; }
    function gearInfo(fig) {
      var B = fig && fig.afkBody; if (!B) return null;
      return { helm: B.shown.helm || null, cape: B.shown.cape || null, weapon: B.shown.weapon || null, shield: B.shown.shield || null, offhand: B.shown.offhand || null, bow: B.shown.bow || null, quiver: B.shown.quiver || null, book: B.shown.book || null, censer: B.shown.censer || null,
        capeAngles: B.cape ? [B.cape.a[0], B.cape.a[1], B.cape.s[0]] : null, attach: B.n,
        skirt: B.skirt ? B.skirt.a.slice() : null, tucked: B.tucked || 0, offHand: B.haft ? B.offErr : null };
    }
    function status(key) { return ST['hero_' + key] || null; }
    return { want: want, set: set, update: update, ready: ready, detach: detach, info: info, gearInfo: gearInfo, status: status, lamp: lamp, ember: ember };
  }

  window.AFKBody = { create: create, BODIES: BODIES, WORK: WORK, FIT: FIT, pick: pick, gearSet: gearSet, design: design, METAL_TINT: METAL_TINT };
})();
