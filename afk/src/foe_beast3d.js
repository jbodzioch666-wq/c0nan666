/* ==========================================================================
 * DEPTHCRAWL AFK - foe_beast3d.js  (four-legged beasts and dragons, for foe3d.js; THREE and the DC3D rigs, no rules)
 * ==========================================================================
 * Wolf, jackal, hyenas (a pack: each its own), the big cats, bear, owlbear, mole, boar, elk, manticore, crocodile, dragon turtle, hydra, the dragons, the
 * wyvern (two legs), the plesiosaur (it swims); the Stalker's wolf, panther and bear too.
 *
 * No recording of an animal is at hand: the gaits come from how real ones go. The length of a stride follows from speed and leg (Alexander's rule on the Froude
 * number), so do its beat, how long a foot stays down and which gait it is (walk: hind, fore, hind, fore; trot: in diagonals; gallop: hind pair, fore pair).
 * A foot is put down where the body will be in the middle of its stance (foe3d's way is known ahead) and stays there: the leg is worked out to it each frame.
 *
 * What a figure does is one PLACE (where its middle stands, how it is turned: the scene's root, its heading on the way, a blow's lunge, a flinch, its own
 * small shifts), asked for now and for a moment ahead (`place`), and a TRUNK over it (height, pitch, chest, neck, head, tail: `trunk`). The feet follow by themselves: one that
 * is too far from where it belongs steps. So a new blow is a table of channels, no more.
 *
 * A SPECIES is a line in KIND (by DC3D's kit, else by the shape of the rig, else PLAIN). Its fields:
 *   way     [units it comes from, seconds it waits out of the picture, seconds it slows down in]      run: from which Froude number it gallops
 *   crawl   (a crocodile) legs out to the sides, the body bent to and fro: the least share of a stride a foot is down      under: how far the feet come in under the hips as it goes (0 the model's own width)
 *   low     how much lower than its model it stands (hip heights)    neck, head: how they are held (radians, + is down)   chest: the same
 *   tail    [lift at the root (+ up), swing, beats a second, along the tail]    sway: how much it shifts its weight    slow: the time of its blows, 1 a wolf's
 *   step    how high it lifts its feet, 1 as others      stub    its tail is a stump that goes with the rump
 *   bend    less of a blow's bending of neck, head and chest (a model whose skin shows its unpainted folds)      keep: its skin's weights are left as they are
 *   give    how much a hit moves it      lunge: the furthest it goes forward with a blow (hip heights)    jaw: how far the jaw opens      blows: [names in BLOWS], in turn
 *   idle    [names in BLOWS] now and then between them
 * A BLOW { at: the impact (seconds, before `slow`), T: its end, by: 'nose' | 'paw' what meets the hero, high: at what part of his height, ch: channels, feet: [[which, up, down]], paws: [...] }. Channels are
 * [time, value, time, value ...], eased through the points; values in hip heights or radians:
 *   f forward (1 = as far as it takes to reach the hero; below 0 hip heights back)   x aside   y height   p pitch (+ nose down)   r rearing on the hind legs   o roll   w turned   c, b the
 *   chest's pitch and turn   n neck   k the front of a long neck   h head   m head aside   t head tipped   j jaw 0..1   T, U the tail up, aside   W wings spread 0..1   F their beat
 *   feet: 'F' | 'H' | 'N' (the foreleg of this blow) | 'O' (the other)      paws: { leg: 'N' | 'O', free: [up, down], key: [time, forward of the shoulder, out, height ...] }
 * `x`, `w`, `m`, `o`, `t`, `b`, `U` are mirrored every other time.
 * ========================================================================== */
(function () {
  'use strict';
  var API = window.AFKFoe; if (!API) return;
  var T = null, PI = Math.PI, SIN = Math.sin, COS = Math.cos, GRAV = 9.81 / 2.035, HERO = { x: 0, z: 0.25, r: 0.15, h: 0.86 };
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(u) { return u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function wrap(a) { return a - 2 * PI * Math.round(a / (2 * PI)); }
  function frac(a) { return a - Math.floor(a); }

  // ------------------------------------------------------------------ the species
  var PLAIN = { way: [2.6, 0, 0.8], run: 9, low: 0.04, chest: 0, neck: 0.05, head: 0, tail: [0, 0.12, 0.35, 0.5], sway: 1, slow: 1.15, give: 0.8, lunge: 1.3, jaw: 0.4, breath: 0.3, blows: ['bite', 'snap'], idle: ['shift'] };
  function like(a, o) { var r = {}, k; for (k in a) r[k] = a[k]; for (k in o) r[k] = o[k]; return r; }
  var DOG = like(PLAIN, { way: [2.15, 0, 0.75], run: 2.6, low: 0.1, chest: 0.06, neck: 0.3, head: -0.16, tail: [0.12, 0.1, 0.55, 0.6], sway: 1.2, slow: 1, give: 1, lunge: 2.4, breath: 0.42, blows: ['lunge', 'snapside', 'leap'], idle: ['shift', 'prowl', 'sniff'] });
  var CAT = like(PLAIN, { way: [2.15, 0, 0.8], run: 2.4, low: 0.17, chest: 0.05, neck: 0.28, head: -0.2, tail: [0.18, 0.42, 0.45, 0.75], sway: 1.1, slow: 1.02, give: 0.95, lunge: 2.4, breath: 0.33, blows: ['swipe', 'pounce', 'lunge'], idle: ['shift', 'prowl'] });
  var BEAR = like(PLAIN, { stub: 1, step: 0.7, way: [2.3, 0, 0.8], run: 3, low: 0.05, chest: 0.03, neck: 0.18, head: 0.02, tail: [0, 0.03, 0.4, 0.5], sway: 1.5, slow: 1.1, give: 0.55, lunge: 1.2, breath: 0.28, blows: ['rearswipe', 'slam', 'bite'], idle: ['shift', 'sway', 'sniff'] });
  var DRAGON = like(PLAIN, { way: [5.2, 0, 0.9], run: 9, low: 0.05, neck: 0.05, head: 0.05, tail: [0.02, 0.1, 0.22, 0.45], sway: 0.7, slow: 1.2, give: 0.28, lunge: 0.7, jaw: 0.5, breath: 0.2, blows: ['maw', 'claw', 'buffet', 'fire'], idle: ['shift', 'survey'] });
  var KIND = {
    wolf: DOG, jackal: like(DOG, { neck: 0.24, tail: [-0.05, 0.14, 0.7, 0.6], blows: ['snapside', 'lunge', 'leap'] }),
    hyena: like(DOG, { low: 0.07, neck: 0.22, way: [2.6, 0, 0.8], lunge: 1.3, slow: 1.1, blows: ['lunge', 'snapside'], idle: ['shift', 'sniff'] }),
    panther: CAT, displacer: like(CAT, { tail: [0.25, 0.45, 0.5, 0.75] }), lion: like(CAT, { low: 0.08, neck: 0.12, head: -0.05, slow: 1.12, give: 0.8, idle: ['shift', 'prowl'] }),
    manticore: like(CAT, { low: 0.08, neck: 0.12, head: -0.06, slow: 1.2, give: 0.65, lunge: 1.3, way: [2.4, 0, 0.8], tail: [0.35, 0.3, 0.4, 0.6], blows: ['swipe', 'winged', 'lunge'] }),
    bear: BEAR, owlbear: like(BEAR, { way: [2.9, 0, 0.8], neck: 0, head: 0, slow: 1.12, give: 0.45, blows: ['rearswipe', 'beak', 'slam'] }),
    mole: like(BEAR, { way: [3.4, 0, 0.9], low: 0, neck: 0, head: -0.05, slow: 1.2, give: 0.5, lunge: 1, bend: 0.4, blows: ['beak', 'snapside', 'butt'], idle: ['shift', 'sniff'] }),
    boar: like(PLAIN, { way: [2.7, 0.45, 0.55], run: 1.1, low: 0.04, chest: 0.06, neck: 0.16, head: 0.06, tail: [0.1, 0.25, 1.3, 0.4], slow: 1.12, give: 0.6, lunge: 1.25, breath: 0.45, blows: ['tusk', 'butt', 'tusk'], idle: ['paw', 'shift', 'paw'] }),
    elk: like(PLAIN, { way: [3.3, 0, 0.85], run: 3.4, low: 0.02, neck: 0.12, head: 0.1, tail: [0.1, 0.12, 0.5, 0.5], slow: 1.1, give: 0.65, lunge: 0.95, breath: 0.3, bend: 0.8, blows: ['antler', 'stamp', 'butt'], idle: ['lower', 'paw', 'shift'] }),
    croc: like(PLAIN, { way: [2.05, 0, 0.6], run: 99, crawl: 0.38, under: 0.85, low: 0.1, neck: -0.03, head: 0, tail: [0, 0.09, 0.3, 0.7], sway: 0.6, slow: 1.05, give: 0.5, lunge: 5, jaw: 0.6, breath: 0.2, blows: ['crocside', 'croclunge', 'crocside'], idle: ['shift', 'gape'] }),
    dturtle: like(PLAIN, { way: [5.3, 0, 0.9], low: 0.03, neck: 0, head: 0, tail: [0, 0.08, 0.2, 0.4], sway: 0.7, slow: 1.25, give: 0.22, lunge: 0.5, jaw: 0.3, breath: 0.16, blows: ['beaklong', 'stomp', 'beakside'], idle: ['shift', 'survey'] }),
    hydra: like(PLAIN, { way: [5.8, 0, 0.9], low: 0.04, neck: 0, head: 0, tail: [0.02, 0.1, 0.25, 0.45], sway: 0.8, slow: 1.35, give: 0.28, lunge: 0.65, jaw: 0.45, breath: 0.2, blows: ['dart'], idle: ['shift'] }),
    dragon: DRAGON, kbd: like(DRAGON, { way: [6.6, 0, 0.9], blows: ['dart', 'claw', 'dart', 'buffet', 'fire'] }),
    wyvern: like(DRAGON, { keep: 1, way: [3.4, 0, 0.9], slow: 1.25, give: 0.4, lunge: 0.8, blows: ['maw', 'buffet', 'mawside', 'fire'], tail: [0.13, 0.12, 0.3, 0.45] }),
    plesio: like(PLAIN, { way: [2.6, 0, 0.9], swim: 1, neck: 0, head: 0, tail: [0, 0.16, 0.4, 0.6], slow: 1.15, give: 0.5, lunge: 2, jaw: 0.35, breath: 0.2, blows: ['dartneck', 'mawside'], idle: [] })
  };

  // ------------------------------------------------------------------ the blows
  var BLOWS = {
    // a wolf's: gathered on the haunches, out and through, a shake of the head, back
    lunge: { at: 0.34, T: 1.05, by: 'nose', high: 0.5, feet: [['F', 0.16, 0.36], ['H', 0.25, 0.47]], ch: { f: [0, 0, 0.15, -0.28, 0.34, 1, 0.46, 1, 0.92, 0], y: [0, 0, 0.15, -0.2, 0.26, 0.05, 0.36, -0.06, 0.5, -0.1, 0.95, 0], p: [0, 0, 0.15, 0.1, 0.25, -0.2, 0.36, 0, 0.5, 0.06, 0.95, 0],
      c: [0, 0, 0.15, 0.1, 0.3, -0.12, 0.45, 0.06, 0.9, 0], n: [0, 0, 0.15, 0.12, 0.26, -0.22, 0.36, 0.1, 0.5, 0.18, 0.9, 0], h: [0, 0, 0.15, -0.1, 0.26, -0.32, 0.35, 0.22, 0.55, 0.08, 0.9, 0], m: [0.34, 0, 0.42, 0.24, 0.52, -0.2, 0.62, 0.08, 0.75, 0], j: [0, 0.1, 0.24, 1, 0.33, 0.9, 0.37, 0, 0.6, 0.15, 0.9, 0], T: [0, 0, 0.3, 0.35, 0.6, 0.1, 1, 0] } },
    // round to the side and a snap across
    snapside: { at: 0.32, T: 0.95, by: 'nose', high: 0.42, feet: [['N', 0.02, 0.16], ['O', 0.14, 0.32], ['H', 0.2, 0.42]], ch: { f: [0, 0, 0.14, -0.12, 0.32, 1, 0.42, 0.95, 0.85, 0], x: [0, 0, 0.16, 0.42, 0.34, 0.25, 0.8, 0], w: [0, 0, 0.16, 0.12, 0.32, -0.3, 0.45, -0.22, 0.85, 0], y: [0, 0, 0.14, -0.2, 0.32, -0.08, 0.85, 0], b: [0, 0, 0.15, 0.12, 0.32, -0.14, 0.8, 0],
      o: [0, 0, 0.15, 0.07, 0.34, -0.08, 0.8, 0], m: [0, 0, 0.16, 0.45, 0.33, -0.35, 0.48, -0.3, 0.8, 0], t: [0, 0, 0.16, -0.2, 0.32, 0.45, 0.5, 0.2, 0.8, 0], n: [0, 0, 0.15, 0.1, 0.32, -0.05, 0.8, 0], h: [0, 0, 0.2, -0.2, 0.32, 0.1, 0.8, 0], j: [0, 0, 0.22, 1, 0.31, 0.8, 0.35, 0, 0.8, 0] } },
    // off the ground with all four
    leap: { at: 0.44, T: 1.2, by: 'nose', high: 0.62, feet: [['F', 0.19, 0.5], ['H', 0.27, 0.6]], ch: { f: [0, 0, 0.2, -0.4, 0.44, 1, 0.54, 1, 1.08, 0], y: [0, 0, 0.2, -0.32, 0.36, 0.42, 0.44, 0.38, 0.56, -0.2, 0.75, -0.05, 1.1, 0], p: [0, 0, 0.2, 0.06, 0.32, -0.5, 0.45, -0.18, 0.55, 0.12, 0.75, 0.02, 1, 0], c: [0, 0, 0.2, 0.14, 0.34, -0.16, 0.52, 0.1, 0.9, 0],
      n: [0, 0, 0.2, 0.12, 0.34, -0.12, 0.45, 0.18, 0.6, 0.1, 1, 0], h: [0, 0, 0.2, -0.15, 0.36, -0.25, 0.45, 0.25, 0.65, 0, 1, 0], j: [0, 0, 0.3, 1, 0.43, 0.9, 0.48, 0, 1, 0], T: [0, 0, 0.35, 0.6, 0.6, -0.1, 1, 0] } },
    // a forepaw drawn back and hooked across
    swipe: { at: 0.36, T: 1.05, by: 'paw', high: 0.5, feet: [['O', 0.1, 0.28], ['H', 0.18, 0.42]], paws: [{ leg: 'N', free: [0.06, 0.52], key: [0.06, 0.1, 0.1, 0.1, 0.2, 0.05, 0.42, 0.75, 0.3, 0.5, 0.36, 0.95, 0.36, 0.95, 0, 0.72, 0.44, 0.7, -0.3, 0.42, 0.52, 0.35, 0, 0.1] }],
      ch: { f: [0, 0, 0.18, -0.22, 0.36, 1, 0.46, 0.9, 0.95, 0], y: [0, 0, 0.18, -0.14, 0.34, 0.03, 0.5, -0.08, 0.95, 0], p: [0, 0, 0.18, 0, 0.32, -0.14, 0.5, 0.06, 0.95, 0], c: [0, 0, 0.2, -0.1, 0.36, -0.14, 0.52, 0.06, 0.9, 0], b: [0, 0, 0.2, 0.18, 0.36, -0.1, 0.46, -0.2, 0.85, 0], w: [0, 0, 0.2, 0.1, 0.4, -0.14, 0.9, 0], o: [0, 0, 0.2, -0.1, 0.4, 0.09, 0.85, 0],
        n: [0, 0, 0.2, -0.08, 0.36, 0.06, 0.9, 0], h: [0, 0, 0.2, -0.15, 0.36, 0, 0.9, 0], j: [0, 0, 0.2, 0.8, 0.45, 0.5, 0.8, 0], T: [0, 0, 0.3, 0.3, 0.8, 0], U: [0, 0, 0.3, -0.3, 0.8, 0] } },
    // low, a wriggle of the haunches, then both forepaws and the teeth
    pounce: { at: 0.48, T: 1.3, by: 'paw', high: 0.6, feet: [['H', 0.3, 0.62]], paws: [{ leg: 'N', free: [0.24, 0.66], key: [0.24, 0.1, 0.1, 0.1, 0.36, 0.5, 0.2, 0.75, 0.48, 1, 0.04, 0.95, 0.58, 0.7, 0.05, 0.4, 0.66, 0.4, 0, 0] }, { leg: 'O', free: [0.26, 0.68], key: [0.26, 0.1, 0.1, 0.1, 0.38, 0.45, 0.2, 0.7, 0.5, 0.9, 0.06, 0.85, 0.6, 0.65, 0.05, 0.35, 0.68, 0.35, 0, 0] }],
      ch: { f: [0, 0, 0.24, -0.35, 0.48, 1, 0.58, 1, 1.15, 0], y: [0, 0, 0.22, -0.36, 0.4, 0.3, 0.5, 0.2, 0.64, -0.2, 0.9, -0.05, 1.2, 0], p: [0, 0, 0.22, 0.03, 0.38, -0.42, 0.5, -0.2, 0.64, 0.1, 1.1, 0], c: [0, 0, 0.22, 0.12, 0.4, -0.18, 0.62, 0.1, 1.1, 0], o: [0.06, 0, 0.12, 0.06, 0.18, -0.06, 0.24, 0],
        n: [0, 0, 0.22, 0.1, 0.4, -0.12, 0.54, 0.16, 1, 0], h: [0, 0, 0.22, -0.18, 0.4, -0.2, 0.52, 0.25, 0.8, 0], j: [0, 0, 0.35, 1, 0.52, 0.6, 0.6, 0, 1, 0], T: [0, 0, 0.36, 0.5, 0.7, 0, 1, 0], U: [0, 0, 0.14, 0.35, 0.26, -0.35, 0.5, 0] } },
    // a plain bite of a heavy animal
    bite: { at: 0.34, T: 1, by: 'nose', high: 0.55, feet: [['N', 0.12, 0.33], ['O', 0.26, 0.44]], ch: { f: [0, 0, 0.16, -0.12, 0.34, 1, 0.44, 0.95, 0.9, 0], y: [0, 0, 0.16, -0.06, 0.34, -0.05, 0.9, 0], p: [0, 0, 0.16, -0.05, 0.34, 0.08, 0.9, 0], c: [0, 0, 0.16, -0.08, 0.34, 0.05, 0.9, 0], n: [0, 0, 0.17, -0.22, 0.34, 0.14, 0.46, 0.16, 0.9, 0], h: [0, 0, 0.2, -0.22, 0.34, 0.18, 0.9, 0],
      m: [0.34, 0, 0.44, 0.22, 0.56, -0.18, 0.7, 0], t: [0, 0, 0.2, 0.14, 0.36, -0.1, 0.7, 0], j: [0, 0, 0.24, 1, 0.33, 0.8, 0.38, 0, 0.9, 0] } },
    snap: { at: 0.3, T: 0.9, by: 'nose', high: 0.45, feet: [['N', 0.1, 0.3]], ch: { f: [0, 0, 0.14, -0.1, 0.3, 1, 0.4, 0.9, 0.8, 0], w: [0, 0, 0.14, 0.12, 0.3, -0.12, 0.8, 0], m: [0, 0, 0.15, 0.4, 0.31, -0.25, 0.8, 0], t: [0, 0, 0.16, -0.15, 0.3, 0.3, 0.8, 0], j: [0, 0, 0.2, 1, 0.3, 0.6, 0.34, 0, 0.8, 0], y: [0, 0, 0.14, -0.1, 0.8, 0] } },
    // up on the hind legs, a forepaw down and across
    rearswipe: { at: 0.46, T: 1.3, by: 'paw', high: 0.72, feet: [['H', 0.14, 0.36]], paws: [{ leg: 'N', free: [0.06, 0.78], key: [0.06, 0.1, 0.1, 0.1, 0.3, 0.3, 0.6, 1.75, 0.4, 0.75, 0.4, 1.7, 0.46, 0.95, 0, 1.25, 0.56, 0.6, -0.35, 0.75, 0.78, 0.35, 0, 0.05] }, { leg: 'O', free: [0.1, 0.72], key: [0.1, 0.1, 0.1, 0.1, 0.3, 0.45, 0.12, 0.95, 0.5, 0.4, 0.15, 0.85, 0.72, 0.3, 0, 0.03] }],
      ch: { r: [0, 0, 0.1, 0.05, 0.32, -0.85, 0.44, -0.78, 0.76, -0.02, 1.2, 0], f: [0, 0, 0.12, -0.1, 0.46, 1, 0.6, 1, 1.2, 0], y: [0, 0, 0.1, -0.08, 0.34, 0.06, 0.78, -0.08, 1.1, 0], c: [0, 0, 0.32, -0.1, 0.5, 0.16, 0.8, 0.04, 1.1, 0], b: [0, 0, 0.32, 0.2, 0.48, -0.16, 0.6, -0.22, 1, 0], o: [0, 0, 0.34, -0.08, 0.54, 0.1, 0.9, 0],
        n: [0, 0, 0.32, 0.25, 0.46, 0.4, 0.8, 0.05, 1.1, 0], h: [0, 0, 0.3, 0.1, 0.46, 0.25, 0.8, 0], j: [0, 0, 0.3, 0.9, 0.5, 0.5, 0.9, 0], W: [0, 0, 0.3, 0.7, 0.6, 0.4, 1, 0] } },
    // up, and both forepaws down with the whole weight
    slam: { at: 0.54, T: 1.4, by: 'paw', high: 0.4, feet: [['H', 0.16, 0.38]], paws: [{ leg: 'N', free: [0.08, 0.64], key: [0.08, 0.1, 0.1, 0.1, 0.34, 0.45, 0.25, 1.7, 0.46, 0.85, 0.15, 1.5, 0.54, 0.95, 0.05, 0.7, 0.64, 0.6, 0.05, 0] }, { leg: 'O', free: [0.08, 0.64], key: [0.08, 0.1, 0.1, 0.1, 0.34, 0.45, 0.25, 1.65, 0.46, 0.85, 0.15, 1.45, 0.54, 0.95, 0.05, 0.65, 0.64, 0.6, 0.05, 0] }],
      ch: { r: [0, 0, 0.1, 0.05, 0.36, -0.9, 0.44, -0.84, 0.58, 0, 0.7, 0.08, 1.2, 0], f: [0, 0, 0.12, -0.1, 0.54, 1, 0.72, 0.95, 1.3, 0], y: [0, 0, 0.1, -0.08, 0.38, 0.1, 0.6, -0.14, 0.75, -0.12, 1.2, 0], c: [0, 0, 0.36, -0.12, 0.56, 0.2, 0.8, 0.08, 1.2, 0], n: [0, 0, 0.36, 0.2, 0.54, 0.25, 0.8, 0.1, 1.2, 0], h: [0, 0, 0.36, 0.15, 0.56, 0.1, 1, 0], j: [0, 0, 0.3, 1, 0.6, 0.4, 1, 0] } },
    // an owl's: the head up and back, the beak down
    beak: { at: 0.36, T: 1.05, by: 'nose', high: 0.6, feet: [['N', 0.12, 0.34], ['O', 0.28, 0.46]], ch: { f: [0, 0, 0.18, -0.14, 0.36, 1, 0.45, 0.9, 0.95, 0], y: [0, 0, 0.18, 0.05, 0.36, -0.1, 0.95, 0], p: [0, 0, 0.2, -0.16, 0.36, 0.12, 0.95, 0], c: [0, 0, 0.2, -0.12, 0.36, 0.1, 0.9, 0], n: [0, 0, 0.2, -0.32, 0.36, 0.2, 0.5, 0.1, 0.9, 0], h: [0, 0, 0.2, -0.3, 0.36, 0.42, 0.55, 0.1, 0.9, 0], t: [0, 0, 0.2, 0.25, 0.36, 0, 0.9, 0] } },
    // the head low, a rush, and the tusks torn up and aside
    tusk: { at: 0.34, T: 1.05, by: 'nose', high: 0.45, feet: [['N', 0.08, 0.22], ['O', 0.2, 0.36], ['H', 0.24, 0.44]], ch: { f: [0, 0, 0.13, -0.18, 0.33, 1, 0.44, 1, 0.95, 0], y: [0, 0, 0.14, -0.13, 0.3, -0.12, 0.42, 0.04, 0.9, 0], p: [0, 0, 0.14, 0.09, 0.3, 0.12, 0.42, -0.14, 0.9, 0], c: [0, 0, 0.14, 0.12, 0.3, 0.12, 0.42, -0.14, 0.9, 0], n: [0, 0, 0.14, 0.25, 0.29, 0.32, 0.42, -0.3, 0.6, -0.12, 0.9, 0],
      h: [0, 0, 0.14, 0.2, 0.29, 0.28, 0.42, -0.4, 0.6, -0.1, 0.9, 0], t: [0, 0, 0.28, -0.15, 0.42, 0.42, 0.7, 0], m: [0, 0, 0.28, 0.18, 0.42, -0.35, 0.7, 0], w: [0, 0, 0.28, 0.06, 0.42, -0.12, 0.9, 0], T: [0, 0, 0.3, 0.5, 0.9, 0] } },
    // head down, all of it behind the skull
    butt: { at: 0.4, T: 1.2, by: 'nose', high: 0.5, feet: [['F', 0.18, 0.34], ['H', 0.24, 0.44], ['F', 0.42, 0.58]], ch: { f: [0, 0, 0.2, -0.45, 0.4, 1, 0.52, 1.05, 1.1, 0], y: [0, 0, 0.2, -0.14, 0.32, 0.02, 0.42, -0.06, 1, 0], p: [0, 0, 0.2, 0.06, 0.3, -0.06, 0.42, 0.08, 1, 0], c: [0, 0, 0.2, 0.08, 0.4, 0.1, 1, 0], n: [0, 0, 0.2, 0.35, 0.38, 0.38, 0.48, 0.1, 1, 0], h: [0, 0, 0.2, 0.3, 0.38, 0.35, 0.5, -0.1, 1, 0], T: [0, 0, 0.3, 0.6, 1, 0] } },
    antler: { at: 0.42, T: 1.25, by: 'nose', high: 0.55, feet: [['N', 0.14, 0.34], ['O', 0.3, 0.46], ['H', 0.3, 0.52]], ch: { f: [0, 0, 0.2, -0.16, 0.42, 1, 0.52, 1, 1.1, 0], y: [0, 0, 0.2, -0.05, 0.42, -0.07, 1.1, 0], p: [0, 0, 0.22, 0.13, 0.42, 0.22, 0.55, 0, 1.1, 0], c: [0, 0, 0.22, 0.14, 0.42, 0.18, 0.6, 0, 1.1, 0], n: [0, 0, 0.22, 0.26, 0.42, 0.3, 0.58, 0.1, 1.1, 0], h: [0, 0, 0.22, 0.6, 0.4, 0.72, 0.55, 0.05, 1, 0],
      m: [0.4, 0, 0.52, 0.22, 0.68, -0.1, 0.9, 0], t: [0.38, 0, 0.5, 0.2, 0.7, 0] } },
    // reared, the forehooves struck down one after the other
    stamp: { at: 0.5, T: 1.35, by: 'paw', high: 0.55, feet: [['H', 0.14, 0.36]], paws: [{ leg: 'N', free: [0.08, 0.66], key: [0.08, 0.1, 0.1, 0.12, 0.34, 0.45, 0.1, 1.3, 0.42, 0.7, 0.06, 1.35, 0.5, 0.85, 0, 0.75, 0.66, 0.45, 0, 0] }, { leg: 'O', free: [0.1, 0.72], key: [0.1, 0.1, 0.1, 0.1, 0.34, 0.35, 0.1, 1.05, 0.5, 0.6, 0.06, 1.15, 0.6, 0.75, 0.02, 0.5, 0.72, 0.4, 0, 0] }],
      ch: { r: [0, 0, 0.1, 0.04, 0.34, -0.5, 0.46, -0.42, 0.68, 0, 1.2, 0], f: [0, 0, 0.12, -0.1, 0.5, 1, 0.68, 0.95, 1.25, 0], y: [0, 0, 0.1, -0.08, 0.36, 0.05, 0.7, -0.05, 1.1, 0], c: [0, 0, 0.34, -0.1, 0.56, 0.08, 1, 0], n: [0, 0, 0.34, 0, 0.52, 0.2, 0.9, 0], h: [0, 0, 0.34, 0.1, 0.52, 0.2, 0.9, 0] } },
    // wings thrown open, the forequarters up, a paw through
    winged: { at: 0.42, T: 1.25, by: 'paw', high: 0.6, feet: [['H', 0.16, 0.38]], paws: [{ leg: 'N', free: [0.08, 0.64], key: [0.08, 0.1, 0.1, 0.1, 0.28, 0.25, 0.35, 1.2, 0.42, 1, 0, 0.95, 0.52, 0.7, -0.25, 0.5, 0.64, 0.4, 0, 0] }, { leg: 'O', free: [0.12, 0.62], key: [0.12, 0.1, 0.1, 0.1, 0.3, 0.35, 0.1, 0.7, 0.5, 0.4, 0.05, 0.4, 0.62, 0.3, 0, 0] }],
      ch: { W: [0, 0, 0.24, 1, 0.6, 0.9, 1.1, 0], F: [0, 0, 0.24, 0.4, 0.44, -0.5, 0.7, 0.1, 1.1, 0], r: [0, 0, 0.28, -0.42, 0.42, -0.3, 0.64, 0, 1.1, 0], f: [0, 0, 0.14, -0.2, 0.42, 1, 0.56, 0.95, 1.15, 0], y: [0, 0, 0.12, -0.12, 0.32, 0.06, 0.62, -0.08, 1.1, 0], b: [0, 0, 0.28, 0.14, 0.46, -0.16, 0.9, 0], n: [0, 0, 0.28, 0, 0.44, 0.22, 0.9, 0], h: [0, 0, 0.44, 0.15, 0.9, 0], T: [0, 0, 0.35, 0.7, 0.9, 0], j: [0, 0, 0.28, 1, 0.5, 0.4, 0.9, 0] } },
    // a crocodile's: the head flung sideways into it, the tail the other way
    crocside: { at: 0.32, T: 1, by: 'nose', high: 0.2, feet: [['N', 0.1, 0.26], ['O', 0.22, 0.36], ['H', 0.24, 0.42]], ch: { f: [0, 0, 0.16, -0.3, 0.32, 1, 0.42, 0.95, 0.9, 0], w: [0, 0, 0.16, 0.24, 0.32, -0.12, 0.44, -0.2, 0.9, 0], b: [0, 0, 0.16, 0.2, 0.32, -0.16, 0.9, 0], m: [0, 0, 0.17, 0.5, 0.33, -0.3, 0.5, -0.3, 0.9, 0], t: [0, 0, 0.17, 0.12, 0.33, -0.3, 0.6, -0.1, 0.9, 0], y: [0, 0, 0.16, 0.1, 0.34, 0.2, 0.9, 0],
      p: [0, 0, 0.3, -0.06, 0.8, 0], n: [0, 0, 0.2, -0.12, 0.34, -0.08, 0.9, 0], h: [0, 0, 0.2, -0.12, 0.34, 0.05, 0.9, 0], j: [0, 0.05, 0.2, 1, 0.3, 0.95, 0.345, 0, 0.9, 0], U: [0, 0, 0.16, 0.5, 0.34, -0.55, 0.9, 0] } },
    // straight out, shut on it and rolled over the jaw
    croclunge: { at: 0.36, T: 1.25, by: 'nose', high: 0.3, feet: [['F', 0.18, 0.36], ['H', 0.24, 0.44]], ch: { f: [0, 0, 0.18, -0.5, 0.36, 1, 0.62, 1, 1.15, 0], y: [0, 0, 0.18, -0.1, 0.3, 0.45, 0.4, 0.3, 0.7, 0.1, 1.1, 0], p: [0, 0, 0.18, 0.02, 0.32, -0.16, 0.7, -0.02, 1.1, 0], n: [0, 0, 0.18, -0.06, 0.34, -0.14, 0.7, 0, 1, 0], j: [0, 0, 0.24, 1, 0.34, 1, 0.385, 0, 1, 0], t: [0.36, 0, 0.48, 0.65, 0.6, -0.55, 0.74, 0.25, 0.9, 0], o: [0.36, 0, 0.48, 0.2, 0.6, -0.18, 0.76, 0.06, 0.95, 0],
      m: [0.38, 0, 0.5, 0.2, 0.62, -0.2, 0.8, 0], U: [0, 0, 0.18, 0.2, 0.36, -0.2, 0.5, 0.4, 0.64, -0.4, 0.9, 0] } },
    // a turtle's: the neck drawn in, then all of it out
    beaklong: { at: 0.34, T: 1, by: 'nose', high: 0.65, feet: [['N', 0.1, 0.34]], ch: { f: [0, 0, 0.18, -0.12, 0.34, 1, 0.44, 0.95, 0.9, 0], y: [0, 0, 0.18, -0.05, 0.34, -0.02, 0.9, 0], n: [0, 0, 0.18, -0.35, 0.34, 0.1, 0.9, 0], k: [0, 0, 0.18, 0.35, 0.34, -0.08, 0.9, 0], h: [0, 0, 0.18, 0, 0.34, 0.1, 0.9, 0], j: [0, 0, 0.26, 1, 0.33, 0.8, 0.37, 0, 0.9, 0], p: [0, 0, 0.18, -0.03, 0.34, 0.05, 0.9, 0] } },
    beakside: { at: 0.34, T: 1.05, by: 'nose', high: 0.6, feet: [['O', 0.1, 0.34]], ch: { f: [0, 0, 0.18, -0.08, 0.34, 1, 0.44, 0.9, 0.9, 0], m: [0, 0, 0.18, 0.55, 0.34, -0.2, 0.5, -0.25, 0.95, 0], n: [0, 0, 0.18, -0.2, 0.34, 0.08, 0.9, 0], w: [0, 0, 0.18, 0.08, 0.36, -0.08, 0.95, 0], t: [0, 0, 0.18, -0.15, 0.34, 0.25, 0.9, 0], j: [0, 0, 0.26, 1, 0.33, 0.8, 0.37, 0, 0.9, 0] } },
    // the forequarters heaved up, and a foot brought down before him
    stomp: { at: 0.44, T: 1.3, by: 'paw', high: 0.15, feet: [], paws: [{ leg: 'N', free: [0.08, 0.46], key: [0.08, 0.05, 0.05, 0.05, 0.28, 0.35, 0.12, 0.62, 0.38, 0.6, 0.05, 0.45, 0.46, 0.65, 0, 0] }], ch: { p: [0, 0, 0.28, -0.13, 0.36, -0.1, 0.45, 0.07, 0.6, 0.03, 1.2, 0], f: [0, 0, 0.14, -0.06, 0.44, 1, 0.7, 0.95, 1.2, 0], y: [0, 0, 0.12, -0.05, 0.28, 0.07, 0.46, -0.1, 0.7, -0.03, 1.2, 0], o: [0, 0, 0.28, 0.06, 0.46, -0.03, 0.9, 0], n: [0, 0, 0.28, -0.12, 0.46, 0.14, 0.9, 0], j: [0, 0, 0.28, 0.9, 0.5, 0.2, 0.9, 0] } },
    // a long neck: drawn back into its bow, thrown out straight, the jaws shut on it
    maw: { at: 0.36, T: 1.15, by: 'nose', high: 0.75, feet: [['N', 0.12, 0.36]], ch: { f: [0, 0, 0.18, -0.14, 0.36, 1, 0.46, 1, 1.05, 0], y: [0, 0, 0.18, 0, 0.36, -0.1, 1, 0], p: [0, 0, 0.18, -0.08, 0.36, 0.09, 1, 0], c: [0, 0, 0.18, -0.06, 0.36, 0.08, 1, 0], n: [0, 0, 0.19, -0.5, 0.36, 0.7, 0.5, 0.6, 1.05, 0], k: [0, 0, 0.19, 0.5, 0.36, -0.45, 0.5, -0.35, 1.05, 0], h: [0, 0, 0.19, 0, 0.36, -0.15, 0.5, 0, 1, 0],
      m: [0.36, 0, 0.46, 0.18, 0.58, -0.14, 0.75, 0], j: [0, 0, 0.24, 1, 0.35, 0.95, 0.39, 0, 1, 0], W: [0, 0, 0.2, 0.55, 0.5, 0.45, 1, 0], F: [0, 0, 0.2, 0.18, 0.38, -0.2, 0.8, 0], T: [0, 0, 0.3, 0.15, 0.9, 0] } },
    mawside: { at: 0.36, T: 1.15, by: 'nose', high: 0.65, feet: [['O', 0.12, 0.36]], ch: { f: [0, 0, 0.18, -0.1, 0.36, 1, 0.46, 0.95, 1.05, 0], w: [0, 0, 0.18, 0.14, 0.37, -0.14, 1, 0], y: [0, 0, 0.18, 0, 0.36, -0.1, 1, 0], n: [0, 0, 0.19, -0.35, 0.36, 0.6, 0.5, 0.5, 1.05, 0], k: [0, 0, 0.19, 0.35, 0.36, -0.35, 1.05, 0], m: [0, 0, 0.19, 0.7, 0.36, -0.15, 0.5, -0.35, 1.05, 0], t: [0, 0, 0.19, -0.2, 0.36, 0.35, 1, 0], j: [0, 0, 0.24, 1, 0.35, 0.95, 0.39, 0, 1, 0],
      W: [0, 0, 0.2, 0.4, 0.5, 0.35, 1, 0], U: [0, 0, 0.2, -0.3, 0.4, 0.3, 1, 0] } },
    dartneck: { at: 0.32, T: 1.1, by: 'nose', high: 0.55, feet: [], ch: { f: [0, 0, 0.17, -0.25, 0.32, 1, 0.42, 1, 1, 0], y: [0, 0, 0.17, 0.1, 0.32, 0.05, 1, 0], p: [0, 0, 0.17, -0.14, 0.32, 0.12, 1, 0], n: [0, 0, 0.17, -0.55, 0.32, 0.5, 0.5, 0.4, 1, 0], k: [0, 0, 0.17, 0.7, 0.32, -0.3, 1, 0], h: [0, 0, 0.17, 0.1, 0.32, -0.15, 1, 0], j: [0, 0, 0.2, 1, 0.31, 0.95, 0.35, 0, 1, 0], m: [0.32, 0, 0.42, 0.2, 0.54, -0.16, 0.7, 0] } },
    // one head, and a second after it (many necks)
    dart: { at: 0.36, T: 1.25, by: 'nose', high: 0.7, many: 1, feet: [['N', 0.12, 0.36]], ch: { f: [0, 0, 0.18, -0.1, 0.36, 1, 0.6, 0.95, 1.15, 0], p: [0, 0, 0.18, -0.06, 0.36, 0.07, 1.1, 0], y: [0, 0, 0.36, -0.05, 1.1, 0], n: [0, 0, 0.19, -0.45, 0.36, 0.75, 0.48, 0.65, 0.95, 0], k: [0, 0, 0.19, 0.45, 0.36, -0.55, 0.48, -0.4, 0.95, 0], h: [0, 0, 0.36, -0.2, 0.9, 0], j: [0, 0, 0.22, 1, 0.35, 0.95, 0.39, 0, 1, 0],
      W: [0, 0, 0.22, 0.4, 0.6, 0.3, 1.1, 0], T: [0, 0, 0.3, 0.12, 0.9, 0] } },
    claw: { at: 0.44, T: 1.25, by: 'paw', high: 0.6, feet: [['O', 0.1, 0.3]], paws: [{ leg: 'N', free: [0.08, 0.66], key: [0.08, 0.1, 0.05, 0.08, 0.28, 0.2, 0.3, 0.75, 0.37, 0.75, 0.3, 0.75, 0.44, 0.95, 0, 0.55, 0.54, 0.65, -0.25, 0.28, 0.66, 0.35, 0, 0] }],
      ch: { f: [0, 0, 0.18, -0.12, 0.44, 1, 0.56, 0.95, 1.15, 0], p: [0, 0, 0.28, -0.16, 0.46, 0.02, 1.1, 0], c: [0, 0, 0.28, -0.08, 0.5, 0.05, 1, 0], b: [0, 0, 0.28, 0.12, 0.46, -0.1, 1, 0], o: [0, 0, 0.28, -0.06, 0.5, 0.06, 1, 0], y: [0, 0, 0.28, 0.02, 0.5, -0.08, 1.1, 0], n: [0, 0, 0.28, -0.25, 0.46, 0.15, 1, 0], k: [0, 0, 0.28, 0.3, 0.5, 0.05, 1, 0], j: [0, 0, 0.3, 0.7, 0.6, 0.2, 1, 0], W: [0, 0, 0.26, 0.7, 0.6, 0.5, 1.1, 0], F: [0, 0, 0.26, 0.2, 0.46, -0.2, 0.9, 0] } },
    // up on its hind legs, both wings thrown forward at him
    buffet: { at: 0.46, T: 1.4, by: 'air', high: 0.6, feet: [], paws: [{ leg: 'N', free: [0.1, 0.7], key: [0.1, 0.1, 0.05, 0.08, 0.32, 0.3, 0.12, 0.6, 0.5, 0.35, 0.1, 0.45, 0.7, 0.3, 0, 0] }, { leg: 'O', free: [0.12, 0.72], key: [0.12, 0.1, 0.05, 0.08, 0.34, 0.25, 0.12, 0.5, 0.52, 0.3, 0.1, 0.4, 0.72, 0.28, 0, 0] }],
      ch: { W: [0, 0, 0.26, 1, 0.75, 1, 1.3, 0], F: [0, 0, 0.3, 0.75, 0.46, -0.65, 0.62, -0.4, 0.85, 0.3, 1.3, 0], r: [0, 0, 0.34, -0.34, 0.46, -0.2, 0.72, 0, 1.2, 0], y: [0, 0, 0.12, -0.08, 0.34, 0.03, 0.72, -0.07, 1.2, 0], n: [0, 0, 0.32, -0.3, 0.48, 0.3, 0.8, 0.1, 1.2, 0], k: [0, 0, 0.32, 0.4, 0.5, -0.1, 1, 0], h: [0, 0, 0.4, 0.1, 1, 0], j: [0, 0, 0.3, 0.9, 0.6, 0.5, 1, 0], T: [0, 0, 0.34, 0.25, 0.9, 0] } },
    // the neck reared, then the breath laid on him
    fire: { at: 0.5, T: 1.7, by: 'air', high: 0.8, feet: [], ch: { n: [0, 0, 0.3, -0.45, 0.44, 0.42, 1.2, 0.45, 1.6, 0], k: [0, 0, 0.3, 0.5, 0.44, -0.2, 1.2, -0.12, 1.6, 0], h: [0, 0, 0.3, -0.1, 0.46, 0.02, 1.2, 0.05, 1.6, 0], p: [0, 0, 0.3, -0.1, 0.46, 0.05, 1.2, 0.05, 1.6, 0], y: [0, 0, 0.3, 0.02, 0.46, -0.07, 1.2, -0.07, 1.6, 0], m: [0.44, -0.12, 0.8, 0.14, 1.2, -0.1, 1.5, 0], j: [0, 0, 0.34, 0.4, 0.44, 1.15, 1.15, 1.1, 1.35, 0, 1.6, 0],
      W: [0, 0, 0.3, 0.8, 1.2, 0.75, 1.65, 0], F: [0, 0, 0.3, 0.3, 0.5, -0.1, 0.7, 0.06, 0.9, -0.08, 1.1, 0.04, 1.6, 0], T: [0, 0, 0.4, 0.15, 1.5, 0] } },
    // ---- between the blows (no impact)
    shift: { T: 1.3, move: 1, ch: {} },
    prowl: { T: 1.7, move: 1.8, ch: { y: [0, 0, 0.5, -0.08, 1.2, -0.06, 1.7, 0], n: [0, 0, 0.5, 0.12, 1.2, 0.1, 1.7, 0], h: [0, 0, 0.5, -0.1, 1.7, 0], T: [0, 0, 0.6, 0.15, 1.7, 0] } },
    sniff: { T: 1.6, ch: { n: [0, 0, 0.4, 0.28, 0.8, 0.22, 1.2, 0.26, 1.6, 0], h: [0, 0, 0.4, 0.12, 0.6, -0.02, 0.8, 0.12, 1, 0, 1.2, 0.1, 1.6, 0], m: [0, 0, 0.5, 0.12, 1.1, -0.14, 1.6, 0] } },
    sway: { T: 1.8, ch: { x: [0, 0, 0.45, 0.07, 1.25, -0.07, 1.8, 0], o: [0, 0, 0.45, 0.03, 1.25, -0.03, 1.8, 0], m: [0, 0, 0.45, -0.2, 1.25, 0.2, 1.8, 0], n: [0, 0, 0.6, 0.1, 1.8, 0], b: [0, 0, 0.45, 0.06, 1.25, -0.06, 1.8, 0] } },
    gape: { T: 1.9, ch: { j: [0, 0, 0.6, 0.75, 1.3, 0.8, 1.5, 0, 1.9, 0], n: [0, 0, 0.6, -0.12, 1.4, -0.12, 1.9, 0] } },
    survey: { T: 2.2, ch: { n: [0, 0, 0.7, -0.14, 1.6, -0.1, 2.2, 0], m: [0, 0, 0.7, 0.2, 1.5, -0.16, 2.2, 0], j: [0, 0, 0.7, 0.35, 1.2, 0.1, 2.2, 0], W: [0, 0, 0.8, 0.22, 1.5, 0.15, 2.2, 0] } },
    lower: { T: 2, ch: { n: [0, 0, 0.5, 0.36, 1.4, 0.36, 2, 0], h: [0, 0, 0.5, 0.4, 1.4, 0.42, 2, 0], m: [0.3, 0, 0.7, 0.14, 1.1, -0.14, 1.5, 0], c: [0, 0, 0.5, 0.07, 1.4, 0.07, 2, 0] } },
    // a forefoot scraped back over the ground, twice
    paw: { T: 1.5, paws: [{ leg: 'N', free: [0.12, 1.28], key: [0.12, 0, 0, 0.02, 0.28, 0.42, 0, 0.28, 0.42, 0.44, 0, 0.03, 0.6, -0.22, 0, 0.012, 0.76, 0.38, 0, 0.26, 0.9, 0.44, 0, 0.03, 1.08, -0.22, 0, 0.012, 1.28, 0.1, 0, 0.05] }], ch: { y: [0, 0, 0.3, -0.05, 1.2, -0.05, 1.5, 0], n: [0, 0, 0.3, 0.14, 0.6, 0.24, 0.8, 0.14, 1.1, 0.24, 1.5, 0], h: [0, 0, 0.3, 0.06, 1.1, 0.12, 1.5, 0], x: [0, 0, 0.2, -0.04, 1.2, -0.04, 1.5, 0], c: [0, 0, 0.6, 0.04, 0.8, 0, 1.1, 0.04, 1.5, 0] } }
  };
  var CH = ['f', 'x', 'y', 'p', 'r', 'o', 'w', 'c', 'b', 'n', 'k', 'h', 'm', 't', 'j', 'T', 'U', 'W', 'F'], IX = {}, MIRROR = { x: 1, o: 1, w: 1, b: 1, m: 1, t: 1, U: 1 }, BENDS = { n: 1, h: 1, m: 1, x: 1, w: 1, c: 1 }, NC = CH.length;
  CH.forEach(function (c, i) { IX[c] = i; });
  // (the tangents through the points: flat at the ends and where it turns round, so nothing overshoots)
  function ease(t, v) {
    var n = t.length, m = new Float32Array(n), i; for (i = 1; i < n - 1; i++) { var a = (v[i] - v[i - 1]) / (t[i] - t[i - 1]), b = (v[i + 1] - v[i]) / (t[i + 1] - t[i]); m[i] = a * b <= 0 ? 0 : 2 * a * b / (a + b); } return { t: Float32Array.from(t), v: Float32Array.from(v), m: m };
  }
  function read(c, t) {
    var T1 = c.t, n = T1.length; if (t <= T1[0]) return c.v[0]; if (t >= T1[n - 1]) return c.v[n - 1]; var i = 1; while (T1[i] < t) i++;
    var d = T1[i] - T1[i - 1], u = (t - T1[i - 1]) / d, w = 1 - u; return c.v[i - 1] * (1 + 2 * u) * w * w + c.m[i - 1] * d * u * w * w + c.v[i] * u * u * (3 - 2 * u) - c.m[i] * d * u * u * w;
  }
  (function () {
    for (var name in BLOWS) {
      var B = BLOWS[name], c, i, k; B.name = name; B.c = new Array(NC).fill(null); B.feet = B.feet || []; B.paws = B.paws || [];
      for (c in B.ch) { var t = [], v = []; for (i = 0; i < B.ch[c].length; i += 2) { t.push(B.ch[c][i]); v.push(B.ch[c][i + 1]); } B.c[IX[c]] = ease(t, v); }
      B.paws.forEach(function (p) { var q = [[], [], [], []]; for (i = 0; i < p.key.length; i += 4) for (k = 0; k < 4; k++) q[k].push(p.key[i + k]); p.c = [ease(q[0], q[1]), ease(q[0], q[2]), ease(q[0], q[3])]; });
    }
  })();

  // ------------------------------------------------------------------ small vector work (arrays, nothing made in a frame)
  var X1, Y1, Z1, qG, qA, qB, qC, qD, qF, qK, vA, vB, vC, vD, vE, M1, E1;
  function tools() {
    if (T) return; T = window.THREE; var q = function () { return new T.Quaternion(); }, v = function () { return new T.Vector3(); };
    X1 = new T.Vector3(1, 0, 0); Y1 = new T.Vector3(0, 1, 0); Z1 = new T.Vector3(0, 0, 1); qA = q(); qB = q(); qC = q(); qD = q(); qF = q(); qK = q(); qG = q(); vA = v(); vB = v(); vC = v(); vD = v(); vE = v(); M1 = new T.Matrix4(); E1 = new T.Euler();
  }
  function eul(q, x, y, z) { return q.setFromEuler(E1.set(x, y, z, 'YXZ')); }
  function up(o, root, v) { for (; o && o !== root; o = o.parent) v.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position); return v; }   // (from a joint's own frame into the root's)

  // what a kit's own skin says, once a geometry: the lowest point of each foot, the muzzle's end
  var SKIN = new WeakMap();
  function skinOf(rig, legs, head) {
    var m = rig.skf; if (!m || !m.skeleton || !m.geometry.attributes.skinIndex) return null; var g = m.geometry, K = SKIN.get(g.attributes.position.array); if (K) return K;
    var B = m.skeleton.bones, J = g.attributes.skinIndex, W = g.attributes.skinWeight, P = g.attributes.position, of = new Int8Array(B.length).fill(-1), i, k; K = { low: legs.map(function () { return 1e9; }), toe: legs.map(function () { return 0; }), heel: legs.map(function () { return 0; }), alow: legs.map(function () { return 1e9; }), nose: null };
    B.forEach(function (b, n) { legs.forEach(function (L, q) { if (b.parent === L.foot || b.parent === L.ank) of[n] = q; }); if (b.parent === head) of[n] = 100; });
    var hb = B.findIndex(function (b) { return b.parent === head; }), hp = new T.Vector3(); if (hb >= 0) { M1.copy(m.skeleton.boneInverses[hb]).invert(); hp.setFromMatrixPosition(M1); } var s = m.scale.x, best = -1e9, bx = 0, by = 0, n = 0, top = hp.y / s + 0.04;
    for (i = 0; i < P.count; i++) { var b0 = 0, w0 = -1; for (k = 0; k < 4; k++) { var w = W.getComponent(i, k); if (w > w0) { w0 = w; b0 = J.getComponent(i, k); } } k = of[b0]; if (k >= 0 && k < 100) { if (P.getY(i) < K.low[k]) K.low[k] = P.getY(i); if (P.getY(i) < K.alow[k] && B[b0].parent === legs[k].ank) K.alow[k] = P.getY(i); } else if (k === 100 && P.getY(i) < top && P.getZ(i) > best) best = P.getZ(i); }
    for (i = 0; i < P.count; i++) if (P.getZ(i) > best - 0.02 && P.getZ(i) <= best && P.getY(i) < top) { bx += P.getX(i); by += P.getY(i); n++; }
    var foot = legs.map(function (L) { var q = B.findIndex(function (b) { return b.parent === L.foot; }); return q < 0 ? null : new T.Vector3().setFromMatrixPosition(M1.copy(m.skeleton.boneInverses[q]).invert()); });
    for (i = 0; i < P.count; i++) { b0 = 0; w0 = -1; for (k = 0; k < 4; k++) { w = W.getComponent(i, k); if (w > w0) { w0 = w; b0 = J.getComponent(i, k); } } k = of[b0]; if (k >= 0 && k < 100 && foot[k] && P.getY(i) < K.low[k] + 0.03 / s) { var dz = P.getZ(i) * s - foot[k].z; if (dz > K.toe[k]) K.toe[k] = dz; if (-dz > K.heel[k]) K.heel[k] = -dz; } }
    K.low = K.low.map(function (y) { return y < 1e8 ? y * s : 0; }); K.k = s; if (n && hb >= 0) K.nose = [bx / n * s - hp.x, by / n * s - hp.y, best * s - hp.z]; SKIN.set(g.attributes.position.array, K); return K;
  }

  // the points of each sole that come to the ground first when the foot is turned: its lowest in front, in the middle and behind, the tip, the heel; each told in the frame of the joint that carries it
  var SOLE = new WeakMap();
  function solesOf(rig, legs, root) {
    var m = rig.skf; if (!m) root.traverse(function (o) { if (o.isSkinnedMesh && (!m || o.geometry.attributes.position.count > m.geometry.attributes.position.count)) m = o; }); if (!m || !m.skeleton || !m.geometry.attributes.skinIndex) return [];
    var g = m.geometry, K = SOLE.get(g.attributes.position.array), B = m.skeleton.bones, i, k, c = legs.map(function (L) { return [L.foot, L.ank, L.knee].filter(Boolean); }); if (!K) {
      var J = g.attributes.skinIndex, W = g.attributes.skinWeight, P = g.attributes.position, of = B.map(function () { return -1; }), n = P.count, dom = new Int16Array(n), b0, w0, w;
      legs.forEach(function (L, q) { var on = c[q].filter(function (j) { return B.some(function (b) { return b.parent === j; }); }), any = on.indexOf(L.foot) >= 0; on.forEach(function (j, z) { if (z === 0 || any && j === L.ank) B.forEach(function (b, x) { if (b.parent === j) of[x] = q; }); }); });
      var lo = legs.map(function () { return 1e9; }), z0 = lo.slice(), z1 = legs.map(function () { return -1e9; }), y, z; K = legs.map(function () { return [-1, -1, -1, -1, -1]; });
      for (i = 0; i < n; i++) { b0 = 0; w0 = -1; for (k = 0; k < 4; k++) { w = W.getComponent(i, k); if (w > w0) { w0 = w; b0 = J.getComponent(i, k); } } dom[i] = k = w0 > 0.6 ? of[b0] : -1; if (k >= 0) lo[k] = Math.min(lo[k], P.getY(i)); }
      if (!g.boundingBox) g.computeBoundingBox(); var tall = (g.boundingBox.max.y - g.boundingBox.min.y) * 0.03;
      for (i = 0; i < n; i++) if ((k = dom[i]) >= 0 && P.getY(i) < lo[k] + tall) { z = P.getZ(i); if (z < z0[k]) { z0[k] = z; K[k][4] = i; } if (z > z1[k]) { z1[k] = z; K[k][3] = i; } }
      for (i = 0; i < n; i++) if ((k = dom[i]) >= 0 && P.getY(i) < lo[k] + tall) { z = clamp(Math.floor((P.getZ(i) - z0[k]) / Math.max(1e-5, z1[k] - z0[k]) * 3), 0, 2); y = K[k][z]; if (y < 0 || P.getY(i) < P.getY(y)) K[k][z] = i; } SOLE.set(g.attributes.position.array, K); }
    m.skeleton.update(); return legs.map(function (L, q) { return K[q].filter(function (x) { return x >= 0; }).map(function (x) { var J = g.attributes.skinIndex, W = g.attributes.skinWeight, b0 = 0, w0 = -1; for (var k = 0; k < 4; k++) if (W.getComponent(x, k) > w0) { w0 = W.getComponent(x, k); b0 = J.getComponent(x, k); } var j = B[b0], v = m.localToWorld(m.getVertexPosition(x, new T.Vector3())); return { j: j, v: v.applyMatrix4(M1.copy(j.matrixWorld).invert()) }; }); });
  }

  // The skin's weights evened out, a slice a frame: a point is moved by the legs of its own side only, and where trunk and leg meet its weights are blended with its neighbours', so that a leg swung far forward or back
  // draws no flaps of skin out between chest and elbow. Nothing changes in the pose it was made in; once a geometry, for every copy of it.
  function* mend(M0, m, side, soft, from, to, leg, high, trunk) {   // side: a bone's side (-1, 0, 1), soft: how freely it is blended (0: head, neck, feet), from / to: the ends of a leg's bone (+) or a tail's (-) in the skin, null for others
    var g = m.geometry, J = g.attributes.skinIndex, W = g.attributes.skinWeight, P = g.attributes.position, ix = g.index && g.index.array, nb = m.skeleton.bones.length; if (!P || !J || !W || !ix || nb > 90 || J.isInterleavedBufferAttribute) return;
    var n = P.count, i, k, b, z, a, u, v, w, s, r, t0 = performance.now(), MS = 1.5, hx = 0, hn = 0; for (b = 0; b < nb; b++) if (side[b]) { hx += Math.abs(from[b].x); hn++; } hx /= Math.max(1, hn);
    var A = new Float32Array(n * nb), N = new Float32Array(n * nb), deg = new Float32Array(n), k0 = new Float32Array(n), grp = new Uint8Array(n), cut = 0, X = ix.slice();
    function away(b, x, y, z) { var p = from[b], q = to[b], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, l = dx * dx + dy * dy + dz * dz, t = l > 0 ? clamp(((x - p.x) * dx + (y - p.y) * dy + (z - p.z) * dz) / l, 0, 1) : 0; return Math.hypot(x - p.x - dx * t, y - p.y - dy * t, z - p.z - dz * t); }
    // (how thick each thigh and upper arm is; what lies much further out than that is chest or belly, however much it was given to the leg)
    var thick = new Float32Array(nb), cnt = new Float32Array(nb), tt = 0; for (i = 0; i < n; i += 3) for (k = 0; k < 4; k++) { b = J.getComponent(i, k); if (from[b] && W.getComponent(i, k) > 0.5) { thick[b] += away(b, P.getX(i), P.getY(i), P.getZ(i)); cnt[b]++; } } for (b = 0; b < nb; b++) thick[b] = cnt[b] ? thick[b] / cnt[b] : 1e9; for (b = 0, tt = 0, k = 0; b < nb; b++) if (from[b] && !side[b] && cnt[b]) { tt += thick[b]; k++; } tt = k ? tt / k : 0; yield; t0 = performance.now();
    for (i = 0; i < n; i++) {
      var x = P.getX(i), y = P.getY(i), zz = P.getZ(i), wt = 0; a = i * nb; for (k = 0; k < 4; k++) { b = J.getComponent(i, k); w = W.getComponent(i, k); if (side[b]) w *= sm((side[b] * x / hx + 0.25) / 0.6); else if (from[b]) wt += w; if (trunk[b] >= 0 && w > 0) { v = w * sm((away(b, x, y, zz) / thick[b] - 0.9) / 1.1); A[a + trunk[b]] += v; w -= v; } A[a + b] += w; }
      if (y < high) { // (below the elbows a point is one leg's, or the tail's; what is neither gets the leg it hangs together with, below)
        var dl = 1e9, dt = 1e9, bl = -1, best = 0, bg = -1; for (b = 0; b < nb; b++) if (from[b]) { w = away(b, x, y, zz); if (side[b]) dl = Math.min(dl, w); else dt = Math.min(dt, w); }
        for (k = 0; k < 4; k++) { b = J.getComponent(i, k); if (leg[b] < 0) continue; w = 0; for (z = 0; z < 4; z++) if (leg[J.getComponent(i, z)] === leg[b]) w += W.getComponent(i, z); if (w > best) { best = w; bg = leg[b]; } }
        if (wt > 0.5 && dl > dt * 0.45 && (dt < tt * 1.4 || dl > dt * 1.3)) grp[i] = 9; else if (best > 0.5) { grp[i] = 1 + bg; for (b = 0; b < nb; b++) A[a + b] = 0; for (k = 0; k < 4; k++) { b = J.getComponent(i, k); if (leg[b] === bg) A[a + b] += W.getComponent(i, k); } } else if (dl < high) grp[i] = 20; } else if (wt > 0.08) { // (a heel that hangs on the tail beside it)
        dl = 1e9; dt = 1e9; bl = -1; for (b = 0; b < nb; b++) if (from[b]) { w = away(b, x, y, zz); if (side[b]) { if (w < dl) { dl = w; bl = b; } } else if (w < dt) dt = w; } if (dl < dt * 0.6) { for (b = 0; b < nb; b++) if (from[b] && !side[b]) A[a + b] = 0; A[a + bl] += wt; } }
      s = 0; for (b = 0; b < nb; b++) s += A[a + b]; if (s > 0) for (b = 0; b < nb; b++) { A[a + b] /= s; k0[i] += A[a + b] * (1 - soft[b]); } else { for (k = 0; k < 4; k++) A[a + J.getComponent(i, k)] += W.getComponent(i, k); } if (!(i & 255) && performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
    for (r = 0, k = 1; r < 60 && k; r++) { k = 0; for (i = 0; i < X.length; i += 3) for (b = 0; b < 3; b++) { u = X[i + b]; v = X[i + (b + 1) % 3]; if (grp[u] === 20) { w = u; u = v; v = w; } if (grp[v] !== 20 || !grp[u] || grp[u] > 8) continue; grp[v] = grp[u]; k++; u *= nb; v *= nb; for (z = 0; z < nb; z++) A[v + z] = A[u + z]; } if (performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
    for (i = 0; i < n; i++) if (grp[i] === 20) grp[i] = 0;
    for (i = 0; i < X.length; i += 3) { u = grp[X[i]]; v = grp[X[i + 1]]; w = grp[X[i + 2]]; if (u && v && u !== v || v && w && v !== w || w && u && w !== u) { X[i + 1] = X[i + 2] = X[i]; cut++; } }
    // (scraps of skin that hang on nothing, left in the air between leg and tail: not drawn)
    var pa = new Int32Array(n), sz = new Int32Array(n), at3 = {}, find = function (q) { while (pa[q] !== q) q = pa[q] = pa[pa[q]]; return q; }; for (i = 0; i < n; i++) { k = P.getX(i).toFixed(4) + ',' + P.getY(i).toFixed(4) + ',' + P.getZ(i).toFixed(4); if (at3[k] === undefined) at3[k] = i; pa[i] = at3[k]; if (!(i & 511) && performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
    for (i = 0; i < X.length; i += 3) if (X[i] !== X[i + 1]) { u = find(X[i]); pa[find(X[i + 1])] = u; pa[find(X[i + 2])] = u; } for (i = 0; i < X.length; i += 3) if (X[i] !== X[i + 1]) sz[find(X[i])]++;
    for (i = 0; i < X.length; i += 3) if (X[i] !== X[i + 1] && sz[find(X[i])] < 400) { X[i + 1] = X[i + 2] = X[i]; cut++; } ix = X;
    for (i = 0; i < ix.length; i += 3) { u = ix[i]; v = ix[i + 1]; w = ix[i + 2]; if (u === v) continue; deg[u] += 1; deg[v] += 1; deg[w] += 1; }
    for (r = 0; r < 26; r++) {   // (each triangle's sides once one way: on a closed skin that is every neighbour once)
      N.fill(0); for (i = 0; i < ix.length; i += 3) { u = ix[i] * nb; v = ix[i + 1] * nb; w = ix[i + 2] * nb; for (b = 0; b < nb; b++) { N[u + b] += A[v + b]; N[v + b] += A[w + b]; N[w + b] += A[u + b]; } if (!(i & 511) && performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
      for (i = 0; i < n; i++) { if (!deg[i]) continue; s = 0.8 * (1 - sm(k0[i] * 1.5)); if (s > 0.01) { a = i * nb; for (b = 0; b < nb; b++) A[a + b] += (N[a + b] / deg[i] - A[a + b]) * s; } if (!(i & 511) && performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
    }
    // (deep in the folds of armpit and groin the skin's normals point any way; when a leg swings out and they come to light, DC3D's rim light lights them up grey: turned as the skin round them lies)
    var F = g.attributes.normal, S0 = F && new Float32Array(n * 3), S1 = F && new Float32Array(n * 3); if (F && !F.isInterleavedBufferAttribute) {
      for (i = 0; i < n; i++) { S0[i * 3] = F.getX(i); S0[i * 3 + 1] = F.getY(i); S0[i * 3 + 2] = F.getZ(i); }
      for (r = 0; r < 10; r++) { S1.fill(0); for (i = 0; i < ix.length; i += 3) { u = ix[i] * 3; v = ix[i + 1] * 3; w = ix[i + 2] * 3; if (u === v) continue; for (b = 0; b < 3; b++) { S1[u + b] += S0[v + b]; S1[v + b] += S0[w + b]; S1[w + b] += S0[u + b]; } } for (i = 0; i < n; i++) { a = i * 3; if (!deg[i]) continue; for (b = 0; b < 3; b++) S0[a + b] = (S0[a + b] + S1[a + b] / deg[i]) / 2; } if (performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
      for (i = 0; i < n; i++) { a = i * 3; w = Math.hypot(S0[a], S0[a + 1], S0[a + 2]); if (w < 1e-4) continue; for (b = 0, u = 0, v = 0; b < nb; b++) if (leg[b] < 0) u += A[i * nb + b]; else v += A[i * nb + b]; if (Math.min(u, v) < 0.1) continue; x = F.getX(i); y = F.getY(i); zz = F.getZ(i); s = sm((0.72 - (x * S0[a] + y * S0[a + 1] + zz * S0[a + 2]) / w) / 0.5); if (s <= 0) continue; x += (S0[a] / w - x) * s; y += (S0[a + 1] / w - y) * s; zz += (S0[a + 2] / w - zz) * s; w = Math.hypot(x, y, zz) || 1; F.setXYZ(i, x / w, y / w, zz / w); } F.needsUpdate = true; }
    var JJ = new J.array.constructor(n * 4), WW = new Float32Array(n * 4); for (i = 0; i < n; i++) { a = i * nb; s = 0; for (k = 0; k < 4; k++) { var top = 0, tb = 0; for (b = 0; b < nb; b++) if (A[a + b] > top) { for (z = 0; z < k; z++) if (JJ[i * 4 + z] === b) break; if (z === k) { top = A[a + b]; tb = b; } } JJ[i * 4 + k] = top > 0 ? tb : JJ[i * 4]; WW[i * 4 + k] = top; s += top; } for (k = 0; k < 4; k++) WW[i * 4 + k] /= s || 1; if (!(i & 511) && performance.now() - t0 > MS) { yield; t0 = performance.now(); } }
    M0.ix = cut ? X : null; J.array.set(JJ); for (i = 0; i < n; i++) W.setXYZW(i, WW[i * 4], WW[i * 4 + 1], WW[i * 4 + 2], WW[i * 4 + 3]); J.needsUpdate = W.needsUpdate = true; M0.nor = F && !F.isInterleavedBufferAttribute ? F.array : null; M0.done = true; fresh(M0);
  }
  // (DC3D makes a new geometry for every figure round the same numbers: mended once, told to the card for each)
  function fresh(M0) { M0.on.forEach(function (g) { var a = g.attributes; if (!a.skinIndex || !g.index) return; if (M0.ix && g.index.array.length === M0.ix.length) { g.index.array.set(M0.ix); g.index.needsUpdate = true; } if (M0.nor && a.normal && a.normal.array !== M0.nor) a.normal.array.set(M0.nor); if (a.normal) a.normal.needsUpdate = true; a.skinIndex.needsUpdate = a.skinWeight.needsUpdate = true; }); M0.on.length = 0; }
  var MENDED = new WeakMap(), JOBS = [];
  function mendSoon(B) {
    var m = B.rig.skf; if (!m || !m.skeleton || !B.legs.length || B.K.keep) return; var key = m.geometry.attributes.skinIndex.array, M0 = MENDED.get(key); if (M0) { M0.on.push(m.geometry); if (M0.done) fresh(M0); return; } M0 = { on: [m.geometry], done: false, ix: null }; MENDED.set(key, M0); var side = [], soft = [], leg = [], trunk = [], high = 0; B.legs.forEach(function (L) { high += (L.h0.y - L.f0.y) * 0.45 / B.legs.length / m.scale.y; });
    var bs = m.skeleton.bones, from = [], to = [], at = bs.map(function (b, i) { return new T.Vector3().setFromMatrixPosition(M1.copy(m.skeleton.boneInverses[i]).invert()).divide(m.scale); }), of = function (j) { var i = bs.findIndex(function (b) { return b.parent === j; }); return i < 0 ? null : at[i]; };
    bs.forEach(function (b, i) { var p = b.parent, s = 0, o = 1, e = null, l = -1, tr = -1; B.legs.forEach(function (L, n) { var c = [L.up, L.knee, L.ank, L.foot].filter(Boolean), q = c.indexOf(p); if (q < 0) return; if (!q) tr = bs.findIndex(function (z) { return z.parent === L.hip.parent; }); l = n; s = L.side; o = p === L.up ? 1 : p === L.knee ? 0.55 : 0; e = c[q + 1] ? of(c[q + 1]) : at[i]; }); B.necks.forEach(function (N) { if (p === N.head) o = 0; else if (N.J.indexOf(p) >= 0) o = N.J.length > 1 ? 0.3 : 0.8; });
      if (!B.K.stub) B.tail.forEach(function (x, q) { if (x.j === p) { e = B.tail[q + 1] ? of(B.tail[q + 1].j) : at[i]; o = 0.7; } }); side.push(s); soft.push(o); from.push(e ? at[i] : null); to.push(e); leg.push(l); trunk.push(B.K.crawl ? -1 : tr); }); JOBS.push(mend(M0, m, side, soft, from, to, leg, B.K.crawl ? 0 : high, trunk));
  }

  // ------------------------------------------------------------------ one animal
  function Beast(S, rig, anim, seed, off) {
    var B = this, body = rig.body, root = body.parent, H = S.h.e.holder, i; B.S = S; B.rig = rig; B.root = root; B.body = body; B.chest = rig.chest || null; B.seed = seed; B.rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; for (i = 0; i < 3; i++) B.rnd();
    var name = rig.mobkBeast || rig.drk || ''; B.kind = KIND[name] ? name : rig.legs[0] && rig.legs[0].flip ? 'plesio' : rig.necks && rig.necks.length > 2 ? 'hydra' : rig.biped ? 'wyvern' : rig.dkW && rig.dkW.length || rig.drk ? 'dragon' : 'plain'; var K = B.K = KIND[B.kind] || PLAIN; B.plain = !!(rig.mobkBeast && !rig.mobkDragon && !rig.mobkFlip);
    // as it is made: DC3D's pose with nothing in it
    var J = joints(rig), was = J.map(function (o) { return [o, o.position.clone(), o.quaternion.clone()]; }); if (anim) anim(rig, 0, 0, 0, 0, 0, null);
    if (B.plain) { body.quaternion.identity(); body.position.x = body.position.z = 0; body.position.y = rig.y0; [rig.chest, rig.neck, rig.head].forEach(function (o) { if (o) o.quaternion.identity(); }); rig.tailJ.forEach(function (x) { x.j.quaternion.identity(); }); }
    S.h.object3D.updateMatrixWorld(true);
    M1.copy(H.matrixWorld).invert().multiply(root.matrixWorld); var p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); M1.decompose(p, q, s); B.rx = p.x; B.rz = p.z; B.rq = 2 * Math.atan2(q.y, q.w); root.getWorldScale(s); B.s = s.x; B.hs = H.getWorldScale(p).x;
    B.inv = new T.Matrix4().copy(root.matrixWorld).invert(); var at = function (o) { return new T.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(B.inv); }, turn = function (o) { return o.getWorldQuaternion(new T.Quaternion()).premultiply(root.getWorldQuaternion(new T.Quaternion()).invert()); };
    B.bp = body.position.clone(); B.bq = body.quaternion.clone(); if (B.chest) { B.cp = B.chest.position.clone(); B.cq = B.chest.quaternion.clone(); }
    // the necks: links, head, jaw, how they are at rest
    var N = rig.necks && rig.necks.length ? rig.necks : [{ J: [rig.neck], head: rig.head, jaw: rig.jaw }];
    B.necks = N.map(function (n, k) { return { J: n.J, q: n.J.map(function (o) { return o.quaternion.clone(); }), head: n.head, hq: n.head.quaternion.clone(), jaw: n.jaw || null, jx: n.jRest || 0, ph: k * 1.7 + B.rnd() * 6, on: k === 0 ? 1 : 0, ay: 0, ap: 0, base: turn(n.J[0].parent) }; }); B.main = 0;
    B.tail = (rig.tailJ || []).map(function (x) { return { j: x.j, q: x.j.quaternion.clone(), y: at(x.j).y }; }); B.tu = 0; if (B.tail.length > 1) { var te = B.tail[B.tail.length - 1]; B.tend = new T.Vector3().copy(te.j.position).multiplyScalar(1.1); B.tendY = Math.max(0.02 * B.bp.y, up(te.j, root, B.tend.clone()).y); up(B.tail[0].j, root, vA.set(0, 0, 0)); B.tlen = vA.distanceTo(up(te.j, root, B.tend.clone())); }
    // the legs
    var skin = null; B.legs = rig.legs.filter(function (L) { return L.up && L.knee && (L.foot || L.paw); }).map(function (L) { return { L: L, hip: L.hip, up: L.up, knee: L.knee, ank: L.ank || null, foot: L.foot || L.paw, fore: L.fz > 0, side: 1 }; });
    if (B.legs.length) skin = skinOf(rig, B.legs, B.necks[0].head); var soles = solesOf(rig, B.legs, root);
    B.legs.forEach(function (L, k) {
      var h = at(L.hip), f = at(L.foot); L.par = L.hip.parent; L.onChest = B.chest && L.par === B.chest; L.hp = L.hip.position.clone(); L.uq = L.up.quaternion.clone(); L.kq = L.knee.quaternion.clone(); L.aq = L.ank ? L.ank.quaternion.clone() : null; L.fq = L.foot.quaternion.clone();
      L.a = L.knee.position.clone(); L.b = (L.ank || L.foot).position.clone(); L.c = L.ank ? L.foot.position.clone() : null; L.rest = turn(L.foot); L.h0 = h; L.f0 = f; L.y = f.y - (skin ? skin.low[k] : 0); L.toe = skin ? skin.toe[k] * 0.8 : 0; L.heel = skin ? skin.heel[k] * 0.8 : 0;
      L.pts = soles[k] || null; if (L.pts) { var fl = 1e9; L.pts.forEach(function (q) { up(q.j, root, vA.copy(q.v)); fl = Math.min(fl, vA.y); if (!skin) { L.toe = Math.max(L.toe, (vA.z - f.z) * 0.8); L.heel = Math.max(L.heel, (f.z - vA.z) * 0.8); } }); if (fl < 1e8) L.y = f.y - fl; }
      L.gm = 0.14; L.side = f.x + h.x >= 0 ? 1 : -1;
      // the way it folds: elbow back, stifle forward, hock back; a leg out to the side in its own plane
      L.ax = new T.Vector3(1, 0, 0); if (K.crawl) { L.ax.copy(L.a).cross(vA.copy(L.b).applyQuaternion(L.kq)).normalize(); L.sk = 1; } else L.sk = L.fore ? -1 : 1; L.sa = L.fore ? 0.12 : -0.85; if (!L.c) L.sa = 0;
      // (a sole with the heel on the ground: hand or foot kept flat from the wrist or the hock down)
      L.flat = !!(L.c && skin && (skin.alow[k] - skin.low[k] / skin.k) * skin.k < 0.045 * (h.y - f.y)); if (L.flat) { L.c2 = L.c; L.c = null; L.sa = 0; L.arest = turn(L.ank); }
      L.f = 0; L.lo = -1.4; L.hi = 2.1; var bl = 0, u, d; for (u = -1.4; u <= 1.2; u += 0.05) { d = reach(L, u, 0); if (d > bl) { bl = d; L.lo = u; } } L.max = bl * 0.995; var sl = bl; for (u = L.lo; u <= 2.4; u += 0.1) { d = reach(L, u, 0); if (d <= sl) { sl = d; L.hi = u; } else break; if (!K.crawl && d < 0.42 * bl) break; } L.min = sl;
    });
    function pair(fore) { return B.legs.filter(function (L) { return L.fore === fore; }); }
    [true, false].forEach(function (fore) { var p2 = pair(fore), n = p2.length || 1, cx = 0, z = 0, hw = 0; p2.forEach(function (L) { cx += L.f0.x / n; z += L.f0.z / n; }); p2.forEach(function (L) { hw += Math.abs(L.f0.x - cx) / n; }); p2.forEach(function (L) { L.nx = cx + L.side * hw; L.nz = z; L.sx = (L.f0.z - z) * 0.8; }); });   // (sx: how the two are set apart, one before the other, as the model stands)
    var hh = 0; B.legs.forEach(function (L) { hh += (L.h0.y - L.f0.y) / B.legs.length; }); B.h = B.legs.length ? hh : B.bp.y * 0.8; if (K.crawl) { B.leg = 0; B.legs.forEach(function (L) { B.leg += L.max / B.legs.length; }); } else B.leg = B.h; B.w0 = Math.sqrt(GRAV / (B.leg * B.s));
    var hz = 0, hy = 0, n2 = 0; B.legs.forEach(function (L) { if (!L.fore) { hz += L.h0.z; hy += L.h0.y; n2++; } }); B.piv = n2 ? new T.Vector3(0, hy / n2 - B.bp.y, hz / n2 - B.bp.z) : new T.Vector3(); B.cut = 1e9; B.low = K.low * B.h; B.legs.forEach(function (L) { L.gx = L.nx; if (!K.under) return; var dy = L.h0.y - B.low - L.f0.y, far = L.nx - L.h0.x, least = Math.sqrt(Math.max(0, L.min * L.min * 1.12 - dy * dy)); L.gx = L.h0.x + (far < 0 ? -1 : 1) * Math.max(Math.abs(far) * (1 - K.under), least); });   // (no nearer than the leg can fold)
    B.legs.forEach(function (L) { var dy = L.h0.y - B.low - L.f0.y - B.h * 0.02 - (L.flat ? 0.1 * B.h : 0), dx = L.gx - L.h0.x, m = L.max * 0.99 + B.h * 0.05; B.cut = Math.min(B.cut, Math.sqrt(Math.max(0.05 * B.h * B.h, m * m - dy * dy - dx * dx)) - Math.abs(L.nz - L.h0.z) * 0.5); }); B.cut = Math.max(B.cut, B.leg * 0.28);
    var nk = B.necks[0]; B.nose = skin && skin.nose && nk.head ? new T.Vector3(skin.nose[0] , skin.nose[1], skin.nose[2]) : N[0].mouth ? N[0].mouth.clone() : new T.Vector3(0, -0.01, 0.15); if (N[0].mouth && !(skin && skin.nose)) B.nose.copy(N[0].mouth);
    was.forEach(function (w) { w[0].position.copy(w[1]); w[0].quaternion.copy(w[2]); });
    // the ribs: the skin's own bones, so that what hangs on the joints stays its size
    B.ribs = null; if (rig.skf && rig.skf.skeleton) { var bs = rig.skf.skeleton.bones; B.ribs = [bs.find(function (b) { return b.parent === body; }), B.chest && bs.find(function (b) { return b.parent === B.chest; })].filter(Boolean); }
    // what goes on
    B.t = off || 0; B.phase = B.rnd(); B.gw = 0; B.gy = 0; B.gait = [0, 1, 0]; B.freq = 1; B.duty = 0.6; B.th = null; B.turn = 0; B.hd = 0; B.val = new Float32Array(NC); B.left = new Float32Array(NC); B.now = new Float32Array(NC); B.blow = null; B.bt = 0; B.need = 0; B.aim = 0; B.count = 0; B.mir = 1; B.near = 0; B.hits = [{ t: 9 }, { t: 9 }, { t: 9 }]; B.hn = 0; B.dr = { x: 0, z: 0, w: 0, X: 0, Z: 0, W: 0 }; B.rest = 1.5 + B.rnd() * 3; B.fid = 0; B.P = { x: 0, z: 0, yaw: 0 }; B.Q = { x: 0, z: 0, yaw: 0 }; B.R = { x: 0, z: 0, y: 0, p: 0, hy: 0, ho: 0, hp: 0, j: 0, T: 0, b: 0 }; B.R2 = { x: 0, z: 0, y: 0, p: 0, hy: 0, ho: 0, hp: 0, j: 0, T: 0, b: 0 };
    B.Pb = new T.Vector3(); B.Qb = new T.Quaternion(); B.Qc = new T.Quaternion(); B.Pc = new T.Vector3(); B.tl = 0; B.tv = 0; B.ly = 0; B.miss = 0; B.speed = 0;
    mendSoon(B);
    B.legs.forEach(function (L) { L.w = { x: 0, z: 0, y: 0, yaw: 0 }; L.from = { x: 0, z: 0, y: 0, yaw: 0 }; L.gd = 0; L.air = 0; L.T = 0; L.at = 1e9; L.free = 0; L.d = new T.Vector3(); L.set = false; L.age = 9; L.hipd = new T.Vector3(); });
  }
  // how long a leg is from the hip to the foot, bent by u (e: the foot's own fold in the air); the way it points is left in vA
  function reach(L, u, e) {
    vA.copy(L.b); if (L.c) { qB.copy(L.aq).multiply(qA.setFromAxisAngle(L.ax, L.sa * u + (e || 0))); vA.add(vB.copy(L.c).applyQuaternion(qB)); }
    qC.copy(L.kq).multiply(qA.setFromAxisAngle(L.ax, L.sk * u)); vA.applyQuaternion(qC).add(L.a); return vA.length();
  }
  function joints(rig) {
    var out = [rig.body, rig.chest], add = function (o) { if (o && out.indexOf(o) < 0) out.push(o); }; (rig.necks && rig.necks.length ? rig.necks : [{ J: [rig.neck], head: rig.head, jaw: rig.jaw }]).forEach(function (N) { N.J.forEach(add); add(N.head); add(N.jaw); });
    rig.legs.forEach(function (L) { add(L.hip); add(L.up); add(L.knee); add(L.ank); add(L.foot || L.paw); add(L.flip); add(L.tipG); }); (rig.tailJ || []).forEach(function (x) { add(x.j); }); (rig.dkW || []).forEach(function (W) { W.g.forEach(add); add(W.w); }); (rig.wings || []).forEach(function (W) { add(W.w); }); (rig.mkBW || []).forEach(function (W) { add(W.a); add(W.b); });
    return out.filter(Boolean);
  }
  var P2 = Beast.prototype;

  // ---- a blow's channels, t seconds into it, mirrored; what the one before left runs out
  P2.chan = function (i, t) { var b = this.blow, c = b && b.c[i], v = c ? read(c, t / this.K.slow) : 0; if (BENDS[CH[i]] && this.K.bend) v *= this.K.bend; if (MIRROR[CH[i]]) v *= this.mir; return v; };
  P2.start = function (name) {
    var B = this, b = BLOWS[name], i, L; for (i = 0; i < NC; i++) B.left[i] = B.now[i]; B.lt = 0; B.blow = b; B.bt = 0; B.need = 0; B.aim = 0; B.side = 0; B.mir = B.count & 1 ? 1 : -1; B.done = 0;
    B.near = -1; B.other = -1; for (i = 0; i < B.legs.length; i++) { L = B.legs[i]; L.used = 0; L.free = 0; if (L.fore) { if (L.side === B.mir) B.near = i; else B.other = i; } } if (B.near < 0) { B.near = B.mir > 0 ? 0 : Math.min(1, B.legs.length - 1); B.other = B.legs.length > 1 ? 1 - B.near : -1; }
    if (b.move) { var a = b.move * B.h * 0.16; B.dr.X = (B.rnd() - 0.5) * 2 * a; B.dr.Z = (B.rnd() - 0.35) * a; B.dr.W = clamp(-B.dr.X / B.h * 0.5 + (B.rnd() - 0.5) * 0.16, -0.2, 0.2); }
  };
  // how far forward the blow has it, t seconds in (units of the figure): back in hip heights, forward by what it takes
  P2.fwd = function (t) { var v = this.blow ? this.chan(0, t) : 0; return v < 0 ? v * this.h : v * this.need; };

  // ---- a flinch: { back, aside, down ... } ta seconds from now
  P2.flinch = function (ta, R) {
    R.x = R.z = R.y = R.p = R.hy = R.ho = R.hp = R.j = R.T = R.b = 0; var g = this.K.give, h = this.h;
    for (var i = 0; i < 3; i++) { var q = this.hits[i], t = q.t + ta; if (t <= 0 || t > 1.4) continue; var slow = 1.25 - 0.25 * g, e = (t < 0.07 * slow ? sm(t / (0.07 * slow)) : 1 - sm((t - 0.07 * slow) / (0.42 * slow))) * q.k * g, s = (t < 0.12 ? sm(t / 0.12) : 1 - sm((t - 0.45) / 0.6)) * q.k * g;
      if (q.miss) { R.z -= 0.3 * h * s; R.y -= 0.1 * h * e; R.hp -= 0.15 * e; R.p -= 0.05 * e; continue; }
      R.z -= (0.12 * e + (q.big ? 0.42 : 0.1) * s) * h; R.x += q.s * 0.06 * h * e; R.y -= (q.big ? 0.17 : 0.09) * h * e; R.p += (q.big ? 0.05 : -0.04) * e; R.hy += q.s * 0.55 * e; R.ho += q.s * 0.35 * e; R.hp += (q.big ? 0.16 : -0.24) * e; R.j += 0.7 * e; R.T -= 0.35 * e; R.b += q.s * 0.12 * e; }
    return R;
  };

  // ---- where its middle is and how it is turned, ta seconds from now (world)
  P2.place = function (ta, o) {
    var B = this, S = B.S, O = S.h.object3D.position, th = B.th, dx = 0, dz = 0, hd = B.hd, f, x = 0, w = 0, t;
    if (B.coming) { var A = B.coming, t1 = A.t + ta, r1 = wayAt(A, t1); dx = r1 - A.r; var k = sm((A.dur - 0.12 - t1) / 0.75); hd = B.hy * 0.94 * k; } else if (B.going) { dx = B.vx * ta; dz = B.vz * ta; }
    var tt = B.turn; if (ta > 0 && tt) tt = tt * Math.exp(-4.5 * ta);
    t = B.bt + ta; f = B.fwd(t); if (B.blow) { x = B.chan(1, t) * B.h; w = B.chan(6, t); } var lk = B.lt != null && B.lt + ta < 0.25 ? 1 - sm((B.lt + ta) / 0.25) : 0; if (lk) { f += B.leftf * lk; x += B.left[1] * B.h * lk; w += B.left[6] * lk; }
    var R = B.flinch(ta, B.R2), a = B.psi * clamp(Math.abs(f) / (B.h * 0.8), 0, 1), yaw = th + hd + tt + B.dr.w + w + a * 0.7, fz = f + B.dr.z + R.z, fx = x + B.dr.x + R.x, c = COS(th + tt + hd + a), s = SIN(th + tt + hd + a), ro = B.S.h.object3D.rotation.y, bx = B.rx * B.hs, bz = B.rz * B.hs;
    o.x = O.x + dx + bx * COS(ro) + bz * SIN(ro) + B.s * (fx * c + fz * s); o.z = O.z + dz - bx * SIN(ro) + bz * COS(ro) + B.s * (-fx * s + fz * c); o.yaw = yaw; return o;
  };
  // where a foot belongs under such a place
  P2.spot = function (L, P, o, stand) { var x = (stand ? L.nx : L.gx) * this.s, z = (L.nz + (stand ? L.sx : 0)) * this.s, c = COS(P.yaw), s = SIN(P.yaw); o.x = P.x + x * c + z * s; o.z = P.z - x * s + z * c; o.yaw = P.yaw; o.y = 0; return o; };

  // ---- one step of a foot
  P2.lift = function (L, dur, high) { var w = L.w, f = L.from; f.x = w.x; f.z = w.z; f.y = w.y; f.yaw = w.yaw; L.air = 1; L.T = Math.max(0.09, dur); L.u = 0; L.high = high; L.age = 0; };
  var SP = { x: 0, z: 0, yaw: 0, y: 0 };
  P2.swing = function (L, dt, stand) {
    var B = this; L.u += dt / L.T; var left = (1 - L.u) * L.T; if (L.u >= 1) left = 0;
    // (it comes down where the body will be in the middle of the time it then stands)
    B.place(B.active ? left + Math.min(B.duty / B.freq * 0.5, B.cut * B.s / Math.max(1e-3, B.vn)) : B.blow && B.blow.at ? left + 0.03 : left + 0.06, B.Q); B.spot(L, B.Q, SP, stand); var u = Math.min(1, L.u), k = u * u * u * (10 - 15 * u + 6 * u * u); k = lerp(k, sm(u), 0.6);
    var f = L.from, w = L.w; w.x = lerp(f.x, SP.x, k); w.z = lerp(f.z, SP.z, k); w.yaw = f.yaw + wrap(SP.yaw - f.yaw) * k; if (B.active) { B.spot(L, B.P, SP, false); var ex = w.x - SP.x, ez = w.z - SP.z, el = Math.hypot(ex, ez), em = B.cut * B.s * 1.08; if (el > em && el < em * 4) { w.x = SP.x + ex / el * em; w.z = SP.z + ez / el * em; } } w.y = f.y * (1 - sm(u * 1.6)) + L.high * SIN(PI * Math.pow(u, 0.85));
    if (u >= 1) { L.air = 0; w.y = 0; L.age = 0; if (B.S.foot && !B.quiet) B.S.foot(L); }
  };

  // ---- the frame
  P2.update = function (dt) {
    var B = this, S = B.S, K = B.K, O = S.h.object3D, fig = S.fig, i, L, h = B.h, s = B.s; B.t += dt;
    var th = O.rotation.y + B.rq; if (B.th == null) { B.th = th; } else { var jump = wrap(B.th - th); if (Math.abs(jump) > 0.4) B.turn += jump; B.th = th; } if (B.turn) { B.turn *= Math.exp(-4.5 * dt); if (Math.abs(B.turn) < 0.004) B.turn = 0; }
    // the way to the hero from here (a companion looks at the foe before it)
    var pet = !fig.v, hx = pet ? O.position.x + 1 : HERO.x, hz = pet ? 0 : HERO.z; B.psi = clamp(wrap(Math.atan2(hx - O.position.x, hz - O.position.z) - th), -0.6, 0.6);
    // coming in, going off, standing
    var my = S.my.way; B.coming = fig.walk && my && my.dur ? my : null; B.going = !B.coming && S.walking; if (B.going) { var sp = fig.leaving ? 1.4 : S.speed; B.vx = (fig.leaving ? 1 : S.dirX) * sp; B.vz = (fig.leaving ? 0 : S.dirZ) * sp; }
    var v = 0; if (B.coming) { v = (wayAt(my, my.t) - wayAt(my, my.t + 0.05)) / 0.05; B.hy = wrap(-PI / 2 - th); } else if (B.going) v = Math.abs(B.vx) + Math.abs(B.vz); B.vn = v; B.fresh = S.t < 0.08 || B.coming && my.t < 0.08; B.speed += (v - B.speed) * (B.fresh ? 1 : Math.min(1, dt * 12));
    if (B.coming) B.hd = B.hy * 0.94 * sm((my.dur - 0.12 - my.t) / 0.75); else if (B.going) B.hd += (wrap(Math.atan2(B.vx, B.vz) - th) * 0.9 - B.hd) * Math.min(1, dt * 5); else B.hd *= Math.exp(-dt * 6);
    // the blow, or something small between two
    if (B.blow) { B.bt += dt; if (B.bt > B.blow.T * K.slow) { B.blow = null; B.rest = 1.2 + B.rnd() * 3.2; B.bt = 0; } } else if (!S.walking && !B.isPack) { B.rest -= dt; if (B.rest < 0 && K.idle.length) { B.start(K.idle[(B.rnd() * K.idle.length) | 0]); B.leftf = 0; } }
    if (B.lt != null) { B.lt += dt; if (B.lt > 0.25) B.lt = null; } var dr = B.dr, e = 1 - Math.exp(-dt * 3.2); dr.x += (dr.X - dr.x) * e; dr.z += (dr.Z - dr.z) * e; dr.w += (dr.W - dr.w) * e; for (i = 0; i < 3; i++) if (B.hits[i].t < 5) B.hits[i].t += dt;
    var kl = B.lt == null ? 0 : 1 - sm(B.lt / 0.25), C = B.now; for (i = 0; i < NC; i++) C[i] = B.chan(i, B.bt) + kl * B.left[i];
    // the gait: from how fast it goes, for a leg of that length
    var want = v > 0.12 * Math.sqrt(GRAV * B.leg * s) || (B.coming && my.t < my.dur - 0.25 && v > 0.02), fr = B.speed * B.speed / (GRAV * B.leg * s); B.gw += ((want ? 1 : 0) - B.gw) * Math.min(1, dt * (want ? 14 : 7)); if (B.fresh && want) B.gw = 1; B.fr = fr;
    if (!K.swim) B.feet(dt, want, fr); else B.gy = 0;
    B.trunk(C, dt); if (!K.swim) B.stand(); B.lay(C, dt);
  };

  var ORDER = { // when each foot comes down, of a stride: walk, trot, gallop (left hind first)
    HL: [0, 0, 0], FL: [0.25, 0.5, 0.52], HR: [0.5, 0.5, 0.13], FR: [0.75, 1, 0.66] };
  P2.feet = function (dt, want, fr) {
    var B = this, K = B.K, i, L, s = B.s, lh = B.leg * s, n = B.legs.length, two = n === 2;
    // stride, beat, how long a foot stands
    var st = 2.4 * lh * Math.pow(Math.max(0.03, fr), 0.34), v = B.speed, cut = 2 * B.cut * s * 0.92, du = clamp(0.5 * Math.pow(Math.max(0.03, fr), -0.16), 0.3, 0.72); if (two) du = Math.max(du, 0.55); if (K.crawl) du = Math.max(K.crawl, du); if (st * du > cut) { if (cut / st > 0.34) du = cut / st; else { du = K.crawl || 0.34; st = cut / du; } }
    var f = Math.max(v / Math.max(1e-4, st), B.w0 * 0.15), g = B.gait, wg = sm((fr - K.run) / 0.7), wt = sm((fr - 0.45) / 0.4) * (1 - wg), k = Math.min(1, dt * 7); if (B.fresh) k = 1; if (K.crawl) { wt = 0.6; wg = 0; } g[0] += (1 - wt - wg - g[0]) * k; g[1] += (wt - g[1]) * k; g[2] += (wg - g[2]) * k; B.freq = f; B.duty = du;
    B.active = want; if (want) B.phase += f * dt; var first = !B.set || !!B.coming && !B.was; B.set = true; B.was = !!B.coming; B.place(0, B.P); B.stride = st;
    for (i = 0; i < n; i++) {
      L = B.legs[i]; var key = (two || !L.fore ? 'H' : 'F') + (L.side < 0 ? 'L' : 'R'), o = ORDER[key], off = o[0] * g[0] + o[1] * g[1] + o[2] * g[2], p = frac(B.phase - off); L.p = p;
      if (first || B.far(L)) { // put down as if it had been going, or standing
        if (want) { if (p < du) { B.place((du / 2 - p) / f, B.Q); B.spot(L, B.Q, L.w, false); } else { B.place((du / 2 - 1 - 0.1) / f, B.Q); B.spot(L, B.Q, L.w, false); B.lift(L, (1 - du) / f, B.h * s * 0.14); L.u = (p - du) / (1 - du); } } else { B.spot(L, B.P, L.w, true); L.air = 0; } if (!L.air) L.w.y = 0; }
      L.age += dt; if (L.free) continue;
      if (L.air) B.swing(L, dt, !want); else if (want && (p >= du && p < du + 0.35 && L.age > 0.3 * du / f || L.age > 0.1 && B.behind(L) > B.cut * s * 1.2 + (L.fore ? 0 : 0.02))) B.lift(L, Math.min((p >= du ? 1 - p : 1 - du) / f, 0.9 / B.w0), B.h * s * (K.crawl ? 0.35 : lerp(0.12, 0.18, clamp(fr / 2.5, 0, 1)) * (K.step || 1)) * (two ? 1.15 : 1));
    }
    if (want) return;
    // standing: a blow's own steps, then whichever foot is too far from where it belongs
    var b = B.blow, t = B.bt / K.slow, up = 0, j; for (i = 0; i < n; i++) if (B.legs[i].air || B.legs[i].free) up++;
    if (b) {
      for (j = 0; j < b.paws.length; j++) { L = B.legs[b.paws[j].leg === 'N' ? B.near : B.other]; if (!L || !L.fore) continue; var fr2 = b.paws[j].free; if (t >= fr2[0] && t < fr2[1]) { if (!L.free) { L.free = 1; L.air = 0; L.from.x = L.w.x; L.from.z = L.w.z; L.from.y = L.w.y; L.from.yaw = L.w.yaw; L.p0 = B.bt; } B.paw(L, b.paws[j], t, b); } else if (L.free) { L.free = 0; B.lift(L, 0.13 * K.slow, B.h * s * 0.02); } }
      for (j = 0; j < b.feet.length; j++) { var F = b.feet[j]; if (t < F[1] || t - F[1] > 0.06) continue; for (i = 0; i < n; i++) { L = B.legs[i]; if (L.free || L.air || !(F[0] === 'F' ? L.fore : F[0] === 'H' ? !L.fore || two : F[0] === 'N' ? i === B.near : i === B.other) || L.used & (1 << j)) continue; L.used |= 1 << j; B.lift(L, (F[2] - F[1]) * K.slow, B.h * s * (K.crawl ? 0.3 : 0.13)); up++; } }
    } else for (i = 0; i < n; i++) if (B.legs[i].free) { B.legs[i].free = 0; B.lift(B.legs[i], 0.14, 0); }
    var worst = -1, wv = 0, ts = 0.85 / B.w0; B.place(ts, B.Q); for (i = 0; i < n; i++) { L = B.legs[i]; if (L.air || L.free) continue; B.spot(L, B.Q, SP, true); var d = Math.hypot(SP.x - L.w.x, SP.z - L.w.z) + Math.abs(wrap(SP.yaw - L.w.yaw)) * lh * 0.25; d /= lh; if (L.age < 0.08) d *= 0.4; if (d > wv) { wv = d; worst = i; } }
    if (worst >= 0 && wv > (up ? 0.3 : 0.13) && up < (two ? 1 : wv > 0.5 ? 3 : 2)) { L = B.legs[worst]; if (up === 1 && !two && wv < 0.6) for (i = 0; i < n; i++) if ((B.legs[i].air || B.legs[i].free) && B.legs[i].fore === L.fore) return; B.lift(L, ts * clamp(0.85 + wv * 0.25, 0.8, 1.2), lh * (K.crawl ? 0.18 : clamp(0.06 + wv * 0.12, 0.06, 0.18))); }
  };
  // how far a foot has been left behind (along the way)
  P2.behind = function (L) { this.spot(L, this.P, SP, false); var vx = this.coming ? -1 : this.vx, vz = this.coming ? 0 : this.vz, l = Math.hypot(vx, vz) || 1; return ((SP.x - L.w.x) * vx + (SP.z - L.w.z) * vz) / l; };
  P2.far = function (L) { var O = this.P; return Math.hypot(L.w.x - O.x, L.w.z - O.z) > (this.h * 3.5 + Math.abs(L.nz) + Math.abs(this.need || 0)) * this.s + 0.3; };
  // a paw in the air by the blow's own points: told from the shoulder
  P2.paw = function (L, p, t, b) {
    var B = this, h = B.h, y = p.c[2], z = read(p.c[0], t), x = read(p.c[1], t), hi = read(y, t), k = sm((t - p.free[0]) / 0.1), P = B.P, c = COS(P.yaw), s = SIN(P.yaw), lx = L.h0.x + L.side * x * h, lz = L.h0.z + z * h, w = L.w; k = p.free[0] > 0 ? k : 1;
    var gx = P.x + B.s * (lx * c + lz * s), gz = P.z + B.s * (-lx * s + lz * c); w.x = lerp(L.from.x, gx, k); w.z = lerp(L.from.z, gz, k); w.y = lerp(L.from.y, Math.max(0, hi) * h * B.s, k); w.yaw = P.yaw;
  };

  // ---- the trunk: from the gait, the breath, the blow and the flinch
  P2.trunk = function (C, dt) {
    var B = this, K = B.K, h = B.h, g = B.gait, gw = B.gw, ph = B.phase * 2 * PI, t = B.t, R = B.flinch(0, B.R), q = 1 - gw, P = B.place(0, B.P), calm = q * (B.blow && B.blow.at ? 0.25 : 1) * K.sway, w0 = B.w0 * 0.35, slow = clamp(B.fr, 0, 1), big = Math.min(1, B.fr * 0.8 + 0.35) * gw;
    var a = B.duty * PI, y, p, o = 0, b = 0, c = 0, w = 0, x = 0;
    // walk: over each pair of feet in turn, the haunches and the chest turned against each other. trot: down on each diagonal, up between. gallop: gathered and stretched once a stride
    y = g[0] * 0.012 * COS(2 * ph - 1) * h - g[1] * 0.04 * COS(2 * (ph - a)) * h + g[2] * 0.05 * SIN(ph - 0.4) * h; p = g[0] * 0.018 * SIN(2 * ph + 0.4) + g[1] * 0.012 * SIN(2 * ph) - g[2] * 0.13 * COS(ph - 1.1);
    c = g[2] * 0.2 * COS(ph + 0.35) + g[0] * 0.02 * SIN(2 * ph + 1); w = (g[0] * 0.045 + g[1] * 0.02) * COS(ph); b = -(g[0] * 0.1 + g[1] * 0.045) * COS(ph); o = (g[0] * 0.035 + g[1] * 0.014) * SIN(ph + 0.3); x = -g[0] * 0.025 * SIN(ph - 0.5) * h;
    if (K.crawl) { w = 0.13 * COS(ph); b = -0.3 * COS(ph); o = 0.03 * SIN(ph); y = Math.abs(SIN(ph)) * 0.06 * h; p = c = x = 0; } if (B.legs.length === 2) { o = 0.05 * SIN(ph); x = -0.07 * h * SIN(ph); w = 0.06 * COS(ph); b = -w * 1.4; y = -0.035 * h * COS(2 * (ph - a)); p = 0.03 * SIN(2 * ph); c = 0; }
    y *= big; p *= big; c *= big; w *= gw; b *= gw; o *= gw; x *= gw;
    if (K.swim) { y = 0.12 * h * SIN(t * 1.1) + 0.16 * h; o = 0.05 * SIN(t * 0.8); p = 0.05 * SIN(t * 1.1 + 1) + gw * 0.04; w = 0.04 * SIN(t * 0.5); }
    // standing: the weight from leg to leg, the breath
    x += calm * h * (0.03 * SIN(t * w0 * 0.9 + B.seed) + 0.012 * SIN(t * w0 * 2.3)); var z = calm * h * 0.025 * SIN(t * w0 * 0.6 + 2); o += calm * 0.016 * SIN(t * w0 * 0.9 + B.seed + 0.5); y += calm * h * 0.007 * SIN(t * 2 * PI * K.breath * 1.3); w += calm * 0.02 * SIN(t * w0 * 0.5 + 1);
    B.tp = p + c; var th = B.th, dy = P.yaw - th, cs = COS(th), sn = SIN(th), O = B.S.h.object3D.position, wx = (P.x - O.x) / B.s, wz = (P.z - O.z) / B.s, lx = wx * cs - wz * sn, lz = wx * sn + wz * cs, off = B.S.h.e.holder.position;
    // (told from the root, which DC3D moves a little by itself when a blow lands: taken out again)
    var ro = B.rq, ox = (off.x + B.rx) * B.hs / B.s, oz = (off.z + B.rz) * B.hs / B.s; lx -= ox * COS(ro) - oz * SIN(ro); lz -= ox * SIN(ro) + oz * COS(ro);
    var r = C[4], pp = p + C[3] + R.p; B.pit = pp + r; B.cyaw = dy + w; eul(B.Qb, pp + r, dy + w, o + C[5] + R.ho * 0.1); vC.copy(B.piv).applyQuaternion(qA.setFromAxisAngle(X1, r)); vD.set(x, 0, z).add(B.piv).sub(vC); vD.y = B.piv.y - vC.y;   // (reared: about the hips)
    vD.applyQuaternion(qA.setFromAxisAngle(Y1, dy)); vE.set(B.bp.x, 0, B.bp.z).applyQuaternion(qA); B.Pb.set(lx + vE.x + vD.x, B.bp.y - B.low + y + C[2] * h + R.y + vD.y, lz + vE.z + vD.z); B.Qb.multiply(B.bq);
    if (B.chest) { eul(B.Qc, c + K.chest * q + C[7], b + C[8] + R.b, -o * 0.4); B.Qc.multiply(B.cq); B.Pc.copy(B.cp); }
    B.cp1 = c + K.chest * q + C[7]; B.cb1 = b + C[8] + R.b;
  };

  // ---- the feet on the ground: how low the hips must come for all of them, then each leg
  P2.hipAt = function (L, o) { o.copy(L.hp); if (L.onChest) o.applyQuaternion(this.Qc).add(this.Pc); return o.applyQuaternion(this.Qb).add(this.Pb); };
  P2.goal = function (L, o) { // (the foot's place in the root's frame)
    var B = this, r = B.S.h.object3D, ow = r.position, off = B.S.h.e.holder.position, th = B.th, c = COS(th), s = SIN(th), x = (L.w.x - ow.x) / B.s, z = (L.w.z - ow.z) / B.s, lx = x * c - z * s, lz = x * s + z * c, ro = B.rq, ox = (off.x + B.rx) * B.hs / B.s, oz = (off.z + B.rz) * B.hs / B.s; return o.set(lx - ox * COS(ro) + oz * SIN(ro), L.y + (L.w.y - r.position.y * 0) / B.s, lz - ox * SIN(ro) - oz * COS(ro)); };
  P2.stand = function () {
    var B = this, i, L, drop = 0, d, m, h = B.h; for (i = 0; i < B.legs.length; i++) { L = B.legs[i]; B.goal(L, L.d);
      // (toes hanging just after it has left the ground, lifted before it comes down; turned about them, so that they do not go into the ground)
      m = 0; if (L.air) { m = L.u; m = (m < 0.6 ? 0.7 * SIN(PI * m / 0.6) : -0.16 * SIN(PI * (m - 0.6) / 0.4)) * clamp(L.high / (0.12 * h * B.s), 0.1, 1.2); } L.roll = m; if (m > 0) L.d.y += L.toe * SIN(m) - L.y * (1 - COS(m)); else if (m < 0) L.d.y += L.heel * SIN(-m) - L.y * (1 - COS(m)); if (L.free || L.air) continue; B.hipAt(L, vC); d = vC.y - L.d.y; if (L.flat) { qA.setFromAxisAngle(Y1, wrap(L.w.yaw - B.th)).multiply(L.arest); vA.copy(L.c2).applyQuaternion(qA); vC.add(vA); d += vA.y; } m = L.max + B.h * 0.05; m = m * m - (vC.x - L.d.x) * (vC.x - L.d.x) - (vC.z - L.d.z) * (vC.z - L.d.z); m = d - Math.sqrt(Math.max(0.2 * L.max * L.max, m)); if (m > drop) drop = m; }
    drop = Math.min(drop, B.h * 0.3); B.drop = drop; B.Pb.y -= drop;
  };

  // a leg, and what of its foot would then be in the ground lifts it (a little more or less a frame, never a leap)
  P2.sole = function (L, dt) {
    var B = this, y = L.d.y, i, k, m = 0; if (L.pts) L.d.y = y + L.gd; B.limb(L); if (!L.pts) return;
    for (k = 0; k < 3; k++) { m = 1e9; for (i = 0; i < L.pts.length; i++) m = Math.min(m, up(L.pts[i].j, B.root, vA.copy(L.pts[i].v)).y); if (m > -0.002 * B.h || L.gd >= L.gm * B.h) break; L.gd = Math.min(L.gm * B.h, L.gd - Math.max(m, -0.2 * L.gm * B.h)); L.d.y = y + L.gd; B.limb(L); }
    if (m > 0 && dt > 0) L.gd = Math.max(0, L.gd - Math.min(m, L.gd * dt * 14)); L.d.y = y;
  };
  P2.limb = function (L) {
    var B = this, h = B.h, i; B.hipAt(L, vC); qF.copy(B.Qb); if (L.onChest) qF.multiply(B.Qc); qD.copy(qF).invert(); vD.copy(L.d); qA.setFromAxisAngle(Y1, wrap(L.w.yaw - B.th)).multiply(qB.setFromAxisAngle(X1, L.roll)); if (L.flat) { qA.multiply(L.arest); if (L.free) qA.slerp(qB.copy(qF).multiply(L.arest), clamp(L.w.y / B.s / (0.25 * h), 0, 1)); qG.copy(qA); vD.sub(vA.copy(L.c2).applyQuaternion(qG)); }
    vD.sub(vC).applyQuaternion(qD);   // vD: from the hip to the foot (or the wrist), in the hip's own frame
    // the shoulder blade glides along
    var gl = L.fore ? 0.16 : 0.08, len = vD.length(), more = Math.max(0, len - L.max * 0.985), gz = clamp(vD.z * gl, -0.07 * h, 0.07 * h); vE.set(0, 0, gz); if (more > 0) vE.addScaledVector(vD, Math.min(more, 0.09 * h) / len); L.hip.position.copy(L.hp).add(vE); vD.sub(vE); len = vD.length();
    // folded in the air: the wrist back, the hock closed
    var u = L.air ? L.u : 0, e = L.air ? SIN(PI * clamp(u * 1.25, 0, 1)) * clamp(L.high / (0.12 * h * B.s), 0.2, 1.3) * (L.fore ? 0.6 : -0.25) : L.free ? clamp((L.w.y / B.s) / h, 0, 1) * (L.fore ? 0.45 : 0) : 0; if (!L.c) e = 0;
    var lo = L.lo, hi = L.hi, f = L.f; for (i = 0; i < 11; i++) { f = i ? (lo + hi) / 2 : f; if (reach(L, f, e) > len) lo = f; else hi = f; } L.f = f; reach(L, f, e); B.miss = Math.max(B.miss, len - vA.length());
    L.knee.quaternion.copy(qC); if (L.c) L.ank.quaternion.copy(qB); vA.applyQuaternion(L.uq).normalize(); vD.normalize(); L.up.quaternion.copy(qK.setFromUnitVectors(vA, vD)).multiply(L.uq);
    // the foot: flat on the ground as it was set down, the toes hanging when it is up
    qK.copy(qF).multiply(L.up.quaternion).multiply(L.knee.quaternion); if (L.flat) { L.ank.quaternion.copy(qK.invert()).multiply(qG); L.foot.quaternion.copy(L.fq); return; } if (L.c) qK.multiply(L.ank.quaternion); qK.invert(); var roll = L.roll;
    qA.setFromAxisAngle(Y1, wrap(L.w.yaw - B.th)); qA.multiply(qB.setFromAxisAngle(X1, roll)).multiply(L.rest); qK.multiply(qA); if (L.free) { var k = clamp(L.w.y / B.s / (0.25 * h), 0, 1); qK.slerp(qA.copy(L.fq).multiply(qB.setFromAxisAngle(X1, -0.15)), k); } L.foot.quaternion.copy(qK);
  };

  // ---- all of it onto the joints
  P2.lay = function (C, dt) {
    var B = this, K = B.K, rig = B.rig, i, j, t = B.t, q = 1 - B.gw, R = B.R, calm = q * (B.blow && B.blow.at ? 0.3 : 1); B.body.position.copy(B.Pb); B.body.quaternion.copy(B.Qb); if (B.chest) B.chest.quaternion.copy(B.Qc); if (dt > 0) B.miss *= 0.95; for (i = 0; i < B.legs.length; i++) B.sole(B.legs[i], dt);
    // the neck and the head: held against what the trunk does, the eyes on him
    var hold = -(B.tp * 0.85 + B.pit - B.tp > 0 ? 0 : 0), dev = B.pit + B.cp1 - K.chest * q, yaw = clamp(B.psi - (B.cyaw - 0) * 0.8 - B.cb1 * 0.8, -0.7, 0.7) * q + (B.gw > 0 ? clamp(-B.cb1 * 0.7, -0.3, 0.3) * B.gw : 0); void hold; B.ly += (yaw - B.ly) * (dt > 0 ? Math.min(1, dt * 9) : 0);
    var nod = calm * (0.03 * SIN(t * 0.9 + B.seed) + 0.018 * SIN(t * 2.1)), look = calm * (0.05 * SIN(t * 0.53 + B.seed) + 0.03 * SIN(t * 1.27)), open = calm * Math.max(0, SIN(t * 0.6 + B.seed)) * 0.16 + (K.crawl ? 0 : 0.03), many = B.blow && B.blow.many, kn = 0.55 * q + 0.35;
    for (i = 0; i < B.necks.length; i++) {
      var N = B.necks[i], n = N.J.length, cn = C[9], ck = C[10], ch = C[11], cm = C[12], ct = C[13], cj = C[14], d = clamp(dev, -0.9, 0.9), lone = B.necks.length === 1;
      if (!lone) { // (each its own: the one that strikes, the next after it, the others drawn up and watching)
        var own = i === B.main ? 1 : 0, sec = i === B.second && many, tm = B.bt / K.slow; if (sec) { var t2 = B.bt - 0.26 * K.slow; cn = B.chan(9, t2); ck = B.chan(10, t2); ch = B.chan(11, t2); cj = B.chan(14, t2); } else if (!own) { var ex = many ? sm(tm / 0.2) * (1 - sm((tm - 0.7) / 0.4)) : 0; cn = (many ? 0 : cn * 0.8) - 0.14 * ex; ck = (many ? 0 : ck * 0.8) + 0.16 * ex; ch = many ? 0 : ch; cj = many ? 0.35 * ex : cj * 0.7; cm = many ? 0 : cm; ct = 0; } else void sec; }
      var ph = N.ph, wv = lone ? (n > 2 ? 0.6 : 0) : 1, half = n / 2;
      for (j = 0; j < n; j++) {
        var back = j < half, x, y; if (n === 1) { x = K.neck * (q * 0.6 + 0.4) + cn + nod * 0.6 - d * 0.5 + R.hp * 0.6; y = (B.ly + look + cm + R.hy) * 0.42; qA.setFromAxisAngle(Y1, y); }
        else { var share = 1 / Math.max(1, Math.round(back ? Math.ceil(half) : n - Math.ceil(half))); x = (back ? cn - d * 0.55 + nod + R.hp * 0.7 : ck - R.hp * 0.3) * share + (j === 0 ? K.neck * q : 0) + wv * SIN(t * 1.1 + ph - j * 0.7) * (0.02 + 0.012 * calm); y = ((B.ly * (lone ? 0.6 : 0.35) + cm * 0.7 + R.hy * 0.7) / n + wv * SIN(t * 0.62 + ph * 1.3 - j * 0.6) * (0.03 + 0.03 * calm)); }
        N.J[j].quaternion.copy(N.q[j]).multiply(eul(qB, x, y, n === 1 ? (ct + R.ho) * 0.3 : 0));
      }
      if (N.ay || N.ap) { qA.copy(N.base).invert(); var ka = B.aimK(i); eul(qC, N.ap * ka, N.ay * ka, 0); N.J[0].quaternion.premultiply(qC); }
      if (N.head) N.head.quaternion.copy(N.hq).multiply(eul(qB, K.head * (q * 0.6 + 0.4) + ch - (n === 1 ? d * 0.42 : d * 0.3) + nod * 0.4 + R.hp * 0.4 - (n > 1 ? 0 : 0), (B.ly * (lone ? 0.4 : 0.3) + look + cm * (n === 1 ? 0.58 : 0.3) + R.hy * 0.5) * (n === 1 ? 1 : 1), ct + R.ho + calm * 0.02 * SIN(t * 0.7 + ph)));
      if (N.jaw) N.jaw.rotation.x = N.jx + K.jaw * clamp(open * (lone ? 1 : 0.5 + 0.5 * SIN(ph)) + cj + R.j * 0.6, 0, 1.2);
    } void kn;
    // the tail: carried, swung, late behind the turns of the body
    var T1 = K.tail, nt = K.stub ? 0 : B.tail.length; if (nt) {
      var yw = B.cyaw + B.cb1 * -0.4; if (dt > 0) { var acc = clamp((yw - (B.ty == null ? yw : B.ty)) / dt, -4, 4); B.ty = yw; B.tv += ((-acc * 0.16 - B.tl) * 60 - B.tv * 9) * Math.min(dt, 0.033); B.tl += B.tv * Math.min(dt, 0.033); }
      var lash = B.kind !== 'plain' && T1[1] > 0.3 ? 0.55 + 0.45 * SIN(t * 0.7 + 1) : 1, amp = T1[1] * (1 + B.gw * 0.3) * lash, om = t * 2 * PI * T1[2], crawl = K.crawl ? B.gw : 0;
      for (j = 0; j < nt; j++) { var e = (j + 1) / nt, sw = SIN(om - j * (4.2 / nt) * T1[3] * 2 + B.seed) * amp * (nt > 5 ? 0.5 : 0.62) * (0.35 + e) + crawl * 0.17 * SIN(B.phase * 2 * PI + 2.6 - j * 0.75), lf = j === 0 ? T1[0] * (1 - 0.3 * B.gw) + C[15] + R.T - B.pit * 0.85 + B.gw * 0.1 : -C[15] * 0.25 / nt - T1[0] * 0.2; if (nt > 5 && j > 0) lf = lf * 0.5; if (j < 2) lf += B.tu * 0.5; B.tail[j].j.quaternion.copy(B.tail[j].q).multiply(eul(qB, lf + 0.02 * SIN(om * 0.7 - j), sw + (C[16] + clamp(B.tl, -0.6, 0.6)) * (j < 3 ? 0.45 : 0.2), 0)); }
    }
    if (nt > 1) { // (its end is not to go into the ground)
      var gap = 0; for (j = Math.max(1, nt - 4); j <= nt; j++) { var tj = B.tail[Math.min(j, nt - 1)]; vA.set(0, 0, 0); if (j === nt) vA.copy(B.tend); up(tj.j, B.root, vA); gap = Math.max(gap, (j === nt ? B.tendY : tj.y) * 0.75 - vA.y); } if (gap > 0) { gap = Math.min(0.5, gap / B.tlen * 1.2); B.tu = Math.min(1.5, B.tu + gap); for (j = 0; j < 2; j++) B.tail[j].j.quaternion.multiply(qB.setFromAxisAngle(X1, gap * 0.5)); } else B.tu *= dt > 0 ? Math.exp(-dt * 5) : 1; }
    B.wings(C, calm); if (K.swim) B.row(C);
    if (B.ribs) { var br = SIN(t * 2 * PI * K.breath) * (1 + 0.8 * B.gw); for (i = 0; i < B.ribs.length; i++) { var a = i ? 0.012 : 0.009; B.ribs[i].scale.set(1 + a * br * 1.4, 1 + a * br, 1); } }
  };
  P2.aimK = function (i) { var B = this, b = B.blow; if (!b || !b.at) return 0; var t = B.bt / B.K.slow - (i === B.second && b.many ? 0.26 : 0); return t < b.at ? sm((t - b.at * 0.45) / (b.at * 0.5)) : 1 - sm((t - b.at - 0.12) / 0.4); };

  P2.wings = function (C, calm) {
    var B = this, r = B.rig, W, i, k = clamp(C[17], 0, 1), f = C[18], fl = calm * 0.03 * SIN(B.t * 1.3) + B.gw * 0.06 * SIN(B.phase * 4 * PI);
    if (r.dkW && r.dkF) { for (i = 0; i < r.dkW.length; i++) { W = r.dkW[i]; var a = W.s * (f * 0.8 + fl - k * 0.12); W.w.rotation.set(0, 0, a); W.g[0].quaternion.identity(); vA.fromArray(W.ax); W.g[1].quaternion.setFromAxisAngle(vA, W.flex * a * W.s); W.g[2].quaternion.copy(W.g[1].quaternion); } }
    else if (r.dkW) for (i = 0; i < r.dkW.length; i++) { W = r.dkW[i]; for (var j = 0; j < 3; j++) { qA.fromArray(W.qf[j]); if (k > 0) qA.slerp(qB.fromArray(W.qs[j]), k); W.g[j].quaternion.copy(qA); } W.g[0].quaternion.premultiply(qA.setFromAxisAngle(Z1, W.s * (f * 0.7 + fl))); W.g[1].quaternion.premultiply(qA.setFromAxisAngle(Z1, W.s * f * 0.25)); }
    else if (r.mkBW) for (i = 0; i < r.mkBW.length; i++) { W = r.mkBW[i]; var F = r.mkWingF, q = 1 - k, s = W.s; W.a.rotation.set(0, s * F[1] * q, -s * (F[0] * q - f * 0.8 - fl)); W.b.rotation.set(0, s * F[3] * q, -s * (F[2] * q - f * 0.3)); }
    else if (r.wings) for (i = 0; i < r.wings.length; i++) { W = r.wings[i]; if (W.w) W.w.rotation.z = W.s * (f * 0.7 + fl + 0.08 * k); }
  };
  // a swimmer's flippers: the fore pair, the hind pair half a beat after it
  P2.row = function () { var B = this, i, L, t = B.t, g = B.gw; B.rw = (B.rw || 0) + 0; for (i = 0; i < B.rig.legs.length; i++) { L = B.rig.legs[i]; if (!L.flip) continue; var a = B.oar = B.phase * 2 * PI + (L.fz > 0 ? 0 : 1.7), s = SIN(a), up = s > 0 ? s : s * 0.75, R = L.r0; L.flip.rotation.set(R.x - COS(a) * (0.08 + 0.14 * g), R.y + L.fx * COS(a) * (0.08 + 0.2 * g), R.z + L.fx * up * (0.16 + 0.2 * g) + (B.blow && B.blow.at ? L.fx * 0.15 * B.now[14] : 0)); if (L.tipG) L.tipG.quaternion.setFromAxisAngle(L.cx, L.fx * 0.3 * SIN(a - 0.9) * (0.5 + 0.6 * g)); void t; } };

  // ---- a blow begins: how far it must go and how the neck must be turned for what strikes to meet the hero
  P2.tip = function (b, o) { // (where the muzzle, or the paw, is in the root's frame as posed now)
    var B = this; if (b.by === 'paw') { var L = B.legs[B.near]; B.hipAt(L, vC); return o.copy(vC); } var N = B.necks[B.main]; o.copy(B.nose); o.applyQuaternion(N.head.quaternion).add(N.head.position); for (var p = N.head.parent; p && p !== B.root; p = p.parent) { o.applyQuaternion(p.quaternion).add(p.position); } return o;
  };
  P2.strike = function (dist) {
    var B = this, K = B.K, list = K.blows, b, i, t0, need, S = B.S, O = S.h.object3D.position; B.leftf = B.blow ? B.fwd(B.bt) : 0; B.start(list[B.count % list.length]); B.count++; b = B.blow; B.dr.X *= 0.4; B.dr.Z *= 0.4; B.dr.W *= 0.4;
    if (B.necks.length > 1) { var nn = B.necks.length; B.main = b.many ? [0, 1, 2, 1, 0][B.count % 5] % nn : 0; if (nn === 5) B.main = b.many ? [2, 1, 3, 2, 0, 4][B.count % 6] : 2; B.second = (B.main + (B.count & 1 ? 1 : nn - 1)) % nn; } else B.second = -1;
    var at = b.at * K.slow; if (b.by === 'air') return at;
    // tried once at the moment of the impact, nothing of it seen
    var keep = B.bt, lt = B.lt, C = B.now, r, sv = B.t; B.lt = null; B.bt = at; B.need = 0; for (i = 0; i < NC; i++) C[i] = B.chan(i, at); for (i = 0; i < 3; i++) B.hits[i].o = B.hits[i].t, B.hits[i].t = 9; for (i = 0; i < B.necks.length; i++) B.necks[i].ay = B.necks[i].ap = 0;
    var th = B.th == null ? S.h.object3D.rotation.y + B.rq : B.th; if (B.th == null) B.th = th; var D = Math.max(0.2, dist) / B.s, rr = (S.fig.v ? HERO.r : 0.12) / B.s, H = HERO.h * b.high / B.s, a = B.psi || 0; if (!S.fig.v) H = Math.min(H, 0.4 / B.s); var off = Math.hypot(B.rx, B.rz) > 0.01 ? (B.rz * B.hs) / B.s : 0;
    var max = K.lunge * B.h, tx, ty, tz; tx = SIN(a) * (D - rr); tz = COS(a) * (D - rr) - off; ty = H;
    for (r = 0; r < 4; r++) {
      B.trunk(C, 0); if (B.legs.length) for (i = 0; i < B.legs.length; i++) B.goal(B.legs[i], B.legs[i].d); B.lay(C, 0); B.tip(b, vE); var ca = COS(a), sa = SIN(a), go = vE.x * sa + vE.z * ca, far = tx * sa + tz * ca;
      if (b.by === 'paw') { var L = B.legs[B.near], out = 0.9 * L.max, dh = vE.y - ty; go += Math.sqrt(Math.max(0.3 * out * out, out * out - dh * dh)); B.need = clamp(far - go + B.need, 0.1 * B.h, max); break; }
      need = clamp(B.need + far - go, 0.1 * B.h, max); B.need = lerp(B.need, need, r ? 0.9 : 1);
      // (the neck's root turned so that the muzzle comes to his height and his side)
      var N = B.necks[B.main]; vD.set(0, 0, 0); up(N.J[0], B.root, vD); var ln = Math.max(0.2 * B.h, Math.hypot(vE.z - vD.z, vE.y - vD.y)), lim = N.J.length > 1 ? 0.75 : 0.42; N.ap = clamp(N.ap + clamp((vE.y - ty) / ln, -0.5, 0.5) * 0.8, -lim, lim); N.ay = clamp(N.ay + clamp((tx - vE.x) / ln, -0.5, 0.5) * 0.7, -lim, lim);
    }
    if (B.second >= 0 && b.many) { B.necks[B.second].ap = B.necks[B.main].ap * 0.9; B.necks[B.second].ay = clamp(-B.necks[B.second].base.y * 0 + (B.second > B.main ? -0.35 : 0.35) * (B.kind === 'kbd' ? -1 : 1), -0.6, 0.6); }
    B.bt = keep; B.lt = lt; B.t = sv; for (i = 0; i < 3; i++) B.hits[i].t = B.hits[i].o; return at;
  };
  P2.react = function (kind, at, k) {
    var B = this, q = B.hits[B.hn++ % 3], big = kind === 'crit' || kind === 'stagger'; if (kind === 'miss') { if (B.blow && B.blow.at || B.K.give < 0.5) return; q.miss = 1; } else q.miss = 0; q.t = -Math.max(0, at); q.big = big; q.k = kind === 'miss' ? 1 : kind === 'block' ? 0.35 : clamp((big ? 0.85 : 0.5) + k * 0.6, 0.3, 1.25); q.s = B.rnd() < 0.7 ? 1 : -1; if (B.blow && B.blow.at) q.k *= 0.55;
  };

  // ------------------------------------------------------------------ the walk-in: waits, comes on evenly, slows down
  function wayAt(A, t) { // (how far from its place, t seconds into it)
    var T0 = A.dur - 0.06, d = A.wait, s = A.slow, v = A.D / Math.max(0.2, T0 - d - s / 2); if (t <= d) return A.D; if (t <= T0 - s) return A.D - v * (t - d); if (t >= T0) return 0; var u = (T0 - t) / s; return v * s * (u * u * u - u * u * u * u * 0.5);   // (its speed eased to nothing)
  }

  API.add('beast', {
    feet: function (S) { return !S.my.all[0].K.swim; },
    is: function (r) { var one = function (q) { return !!(q && q.body && q.legs && (q.legs.length === 4 || q.biped && q.legs.length === 2) && (q.mobkBeast || q.drk) && q.head && !q.mobkArach && !q.arms && !q.serpent && (q.legs[0].flip || q.legs[0].up)); }; return one(r) || !!(r.subs && r.subs.length && r.subs.every(function (s) { return s.meta && one(s.meta.rig); })); },
    joints: function (r) { return r.subs ? r.subs.reduce(function (a, s) { return a.concat(joints(s.meta.rig)); }, []) : joints(r); },
    begin: function (S) {
      tools(); var r = S.rig, sd = 7 + ((S.fig.v && S.fig.v.lvl || 3) * 31 + Math.floor(performance.now())) % 9973; S.my = { way: { t: 0, dur: 0, D: 3, wait: 0, slow: 0.8, r: 0 }, turn: 0 };
      S.my.all = r.subs ? r.subs.map(function (s, i) { var B = new Beast(S, s.meta.rig, s.meta.anim, sd + i * 977, i * 1.37); B.isPack = false; B.count = i; return B; }) : [new Beast(S, r, S.h.e.anim, sd, 0)]; var w = S.my.all[0].K.way; S.my.way.D = w[0]; S.my.way.wait = w[1]; S.my.way.slow = w[2];
    },
    way: function (S, u, dur) { var A = S.my.way; A.dur = dur; A.t = u * dur; A.r = wayAt(A, A.t); return A.r; },
    pose: function (S, dt) { var a = S.my.all, i; if (JOBS.length && dt > 0) { try { if (JOBS[0].next().done) JOBS.shift(); } catch (e) { JOBS.shift(); } } for (i = 0; i < a.length; i++) a[i].update(dt); if (S.my.next && (S.my.next.t -= dt) <= 0) { a[S.my.next.i].strike(S.my.next.d); S.my.next = null; } },
    strike: function (S, dist) { var a = S.my.all, i = S.my.turn++ % a.length, r = a[i].strike(dist); S.my.to = S.t + a[i].blow.T * a[i].K.slow; S.my.who = i; if (a.length > 1) S.my.next = { t: 0.24, i: (i + 1) % a.length, d: dist }; return r; },
    drop: function (S) { var B = S.my.all[0], k = !S.rig.subs && S.kept && S.kept.find(function (q) { return q.o === B.body; }); if (!k) return; vA.copy(B.body.position).sub(k.p); vA.y = 0; B.root.updateWorldMatrix(true, false); vA.applyMatrix3(new T.Matrix3().setFromMatrix4(B.root.matrixWorld)); var o = S.h.object3D.position; o.x += vA.x; o.z += vA.z; },   // (killed in the middle of a lunge it falls where it is)
    busy: function (S) { return Math.max(0, (S.my.to || 0) - S.t - 0.15); },
    react: function (S, kind, at, k) { var a = S.my.all; a[(S.my.who || 0) % a.length].react(kind, at, k); if (a.length > 1 && kind !== 'miss') a[((S.my.who || 0) + 1) % a.length].react('block', at + 0.06, k); return true; },
    info: function (S) { var B = S.my.all[S.my.who || 0]; return { species: B.kind, n: S.my.all.length, blow: B.blow ? B.blow.name : null, need: +(B.need * B.s).toFixed(3), gait: B.gait.map(function (g) { return +g.toFixed(2); }), beat: +B.freq.toFixed(2), duty: +B.duty.toFixed(2), fr: +(B.fr || 0).toFixed(2), down: B.legs.map(function (L) { return !L.air && !L.free; }), short: +(B.miss * B.s).toFixed(3), leg: +(B.h * B.s).toFixed(3), sole: B.legs.map(function (L) { return [L.y, L.toe, L.heel, L.flat ? 1 : 0].map(function (v) { return +(v * B.s).toFixed(3); }); }), feet: B.legs.map(function (L) { return [+L.w.x.toFixed(4), +L.w.z.toFixed(4)]; }) }; }
  });
  API.beasts = { KIND: KIND, BLOWS: BLOWS };
})();
