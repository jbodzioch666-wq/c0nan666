/* ==========================================================================
 * DEPTHCRAWL AFK - body3d.js  (realistic hero bodies on the DC3D rig; THREE and DC3D only, no rules)
 * ==========================================================================
 * One classic script, one global: AFKBody. scene3d.js makes one driver and calls it for each hero figure.
 *
 *   AFKBody.BODIES         the class designs by class: { cls, people, key, h?, bare?, set { helm, cape, weapon, shield, offhand, bow, quiver, book, censer, fit?, pose? } } - each
 *                          class's own body; `bare` the same person in work clothes; `set` its gear art
 *                          (worn on both; `fit` its own sizes over FIT, in metres of the design body: `h` its height,
 *                          1.75 unless given, so a set keeps its size against the body it was made for)
 *   AFKBody.pick(spec, work) -> key | null   which body a hero {cls, gear} wears: the class's design in a fight, its `bare` body (the
 *                          same person in work clothes) at a trade (work) and with no chest on
 *   AFKBody.gearSet(spec, work) -> set | null   the gear art that body wears: the class's set in fights, none at work
 *   AFKBody.design(cls) -> BODIES entry | null   the class's own design
 *   Every class has looks by tier (`shapes`, see BODIES.warden and NEWFIT): a body and a set of pieces for every few tiers: pick gives the body of the chest's
 *                          tier, gearSet a set put together piece by piece (cape and cloak by the chest, the helm by the head, the weapon and the
 *                          off-hand by their own items). A shape whose file is missing falls back to the class's nearest one that is there.
 *   AFKBody.shapeAt(cls, tier) -> the shape | null;  AFKBody.showTier(cls) -> the tier of the class's best-known look (new-game pictures)
 *   AFKBody.create({ T, onChange }) -> driver
 *     .want(key)             start loading a body's file (art/heroes/<key>.js) and its set's gear ahead of need
 *     .set(fig, key, o)      the body this figure should wear (null: DC3D's own); o { chest, head, weapon, offhand: tiers 1..12,
 *                            helm: bool (a head piece worn), cape: bool (the look has a cape), set: the gear set (gearSet; left
 *                            out: the body's own design's) } (a number: every tier)
 *     .update(fig, dt)       after the figure's DC3D update: puts the body and its gear on once the figure and the files are ready,
 *                            again when DC3D stands up a fresh copy (after a death); swings the cape; the hit flash
 *     .ready(fig) -> Promise  resolves once the body (and its gear) is on and every texture has loaded (portraits)
 *     .whole(fig) -> bool     nothing left to wait for: the body and its gear on, their pictures loaded (or it gets none)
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
 * The hands: hands3d.js finds the fingers in the body's own mesh when it is loaded and gives them bones; here they close on what is held
 * (holdRod, gripOn, poseHands) - on the piece's own cross-section at each finger - and rest a little curled when empty.
 * The tier's look: a file with a finish mask (tex.mask) is recoloured by finish3d.js - plate, trim, cloth, wear, patterns; one without keeps its own
 * colours with its steel tinted (METAL_TINT / METAL_ROUGH).
 * ========================================================================== */
(function () {
  'use strict';
  var HIDE_LAYER = 31;
  var KEEP = ['weapon', 'shield', 'offWpn', 'tome', 'ranged', 'bow', 'quiver'];
  // the plate's tint by tier, for the files without a finish mask (our metals over the model's own steel, which reads as iron): copper .. worldheart
  var METAL_TINT = ['#c8825a', '#ffffff', '#6a6e78', '#e4ecf8', '#6a9a82', '#b4c4e0', '#c8a060', '#f0c870', '#6a5a82', '#f4f8ff', '#80c0c0', '#b05040'];
  var METAL_ROUGH = [1.1, 1.0, 0.95, 0.85, 0.85, 0.8, 0.8, 0.75, 0.75, 0.7, 0.65, 0.65];

  // ---------------------------------------------------------------- the bodies (the rollout adds entries here)
  var GUARD2 = { at: [0.32, -0.5, 0.62], dir: [-0.7, 0.66, 0.34], edge: [0.1, 0, 1] };
  var GUARD2R = { at: [0.3, -0.5, 0.62], dir: [-0.5, 0.82, 0.25], edge: [0.1, 0, 1] };   // (the portraits: the haft further out over the shoulder, the face clear)
  var BODIES = {
    // The Human Shieldwarden: four shapes, three tiers each (finish3d.js gives every tier its own metal). `set` and `key` are the class's best-known
    // look - the Soldier - for all that does not go by a tier (design, the headgear button, the bare chest's cape); `show` its tier: the new-game
    // screen's pictures wear that. A shape: { from: its first tier, key: its body, set: its pieces with their own `fit` (metres; over FIT; `fit.helm.closed`:
    // a visor over the whole face), stray?, headw?: its body's own numbers in place of the class's in STRAY / HEADW }. A piece left out is not worn.
    warden: { cls: 'warden', people: 'human', key: 'warden', bare: 'base', show: 4,
      set: { helm: 'warden_helm', cape: 'warden_cape', weapon: 'warden_sword', shield: 'warden_shield', fit: { helm: { closed: true } },
        // (between blows the shield arm let down a little: the fist behind the shield, not beside the chin)
        pose: { idle: { o: { sh: [0.42, 0, 0.15] } } } },
      shapes: [
        { from: 1, key: 'warden1', set: { helm: 'warden1_helm', weapon: 'warden1_sword', shield: 'warden1_shield', fit: { helm: { closed: false, w: 1.58, sy: 0.8, top: 0.018, shrink: 0.95 }, weapon: { len: 0.88 }, shield: { h: 0.62 } } } },
        { from: 4, key: 'warden', set: { helm: 'warden_helm', cape: 'warden_cape', weapon: 'warden_sword', shield: 'warden_shield', fit: { helm: { closed: true } } } },
        { from: 7, key: 'warden3', set: { helm: 'warden3_helm', cape: 'warden3_cape', weapon: 'warden3_sword', shield: 'warden3_shield', fit: { helm: { closed: true, w: 1.26 }, shield: { h: 0.76 } } } },
        { from: 10, key: 'warden4', set: { helm: 'warden4_helm', cape: 'warden4_cape', weapon: 'warden4_sword', shield: 'warden4_shield', fit: { helm: { closed: true }, shield: { h: 0.8 } } } }
      ] },
    // the Dwarf Vowblade: steel and brass plate over a pale blue tabard; an open helm, a one-handed warhammer, a round shield
    vow: { cls: 'vow', people: 'dwarf', key: 'vow', bare: 'dwork',
      set: { helm: 'vow_helm', weapon: 'vow_hammer', shield: 'vow_shield', fit: { weapon: { len: 0.7, grip: 0.03, shape: [[0.3, 1, 0.3], [0.38, 0.8, 0.4], [0.661, 0.8, 0.625]] }, shield: { h: 0.66, small: { h: 0.56 } },
        helm: { w: 1.22, snout: 0.4, small: { w: 1.06, shrink: 0.78, top: 0.012 } } },
      // (a ready stance between blows: the fist at the hip, the hammer tipped forward and out, its head under the chin's height)
      pose: { idle: { w: { sh: [0.25, 0, 0.1], hand: [0.5, 0, -0.4] }, o: { sh: [0.42, 0, 0.6] } },   // (o: the shield arm down and out: the fist beside the face, not before the mouth)
        // (the portrait as POSE.rest, the forearm a little more upright under the smaller round shield)
        rest: { w: { sh: [0.45, 0, 0.18], el: 0.5, hand: [1.1, 0, -0.45] }, o: { sh: [0.35, 0, 0.1], el: 0.3 }, shield: { sh: [0.75, -0.6, 0.1], el: -0.6 } } } } },
    // the Wood Elf Stalker: dark green and brown leather, a leather skirt, knee guards and tall boots, the hood down; a yew longbow
    // (its string and arrow DC3D's own, drawn between the art's nocks) and a back quiver of green and brown leather
    stalker: { cls: 'stalker', people: 'woodelf', key: 'stalker', bare: 'elfwork',
      set: { bow: 'stalker_bow', arrow: 'stalker_arrow', quiver: 'stalker_quiver', strap: 'stalker_strap', cloak: 'stalker_cloak', hoodUp: 'stalker_hood_up', hoodDown: 'stalker_hood_down',
        fit: { bow: { len: 1.45, brace: 0, draw: 0.055, nock: 0.9, arrow: 0.92, string: '#8d7450' } },
        // (the portrait: both arms let down; the bow hand not turned - DC3D keeps the bow upright by the forearm's own angle)
        pose: { rest: { w: { sh: [0.3, 0, 0.12], el: 0.35 }, o: { sh: [0.3, 0, 0.1], el: 0.3 } } } } },
    // the Tiefling Hexbinder: a knee-length dark violet wool coat over a charcoal tunic, belts with pouches and bone charms, small
    // ram's horns curled close round the head; a blackthorn wand with a violet crystal in a bone claw, a closed grimoire in the
    // off hand; a circlet of blackened iron, bone and a violet crystal with a short veil behind, the horns outside it
    hex: { cls: 'hex', people: 'tiefling', key: 'hex', bare: 'tfwork',
      set: { helm: 'hex_helm', weapon: 'hex_wand', book: 'hex_grimoire', fit: { helm: { seat: { at: 0.075, room: 0.003, rim: [0.0525, 0.058, -0.047, 0.061] }, w: 1, top: 0, shrink: 1, snout: 1, keep: 0.02, gap: 0.002, drape: 0.061, small: { shrink: 1 }, on: { hex: { at: 0.098 }, tfwork: { at: 0.098 }, dbwork: { keep: 0.06 } } },  weapon: { len: 0.46, grip: 0.0, ember: [0, 0.35, 0] }, book: { pos: [-0.012, -0.02, 0.095], rot: [0, Math.PI / 2, 0] } },
        // (between casts the book arm hangs a little out at the side, the book upright on the palm's outer side with the fingers
        // round its cover, the fore edge forward - DC3D holds its open tome up to read, and a shut book there hid the face)
        // (a cast: the shut book presented to the foe, the forearm up before the shoulder, not held up to read)
        // (at rest the same book arm, the wand down by the leg: the common rest drew the arm in through his side)
        pose: { idle: { o: { sh: [0.5, 0, -0.55], el: 0.6 } }, rest: { w: { sh: [0.45, 0, 0.18], el: 0.5, hand: [1.1, 0, -0.45] }, o: { sh: [0.5, 0, -0.55], el: 0.6 }, bare: { sh: [0.35, 0, 0.1], el: 0.3 } }, cast: { book: { at: [0.12, -0.3, 0.56], pole: [0.5, -1, -0.2] } } } } },
    // the Half-Orc Bloodreaver: grey-green skin, small lower tusks, a black hair knot; a charcoal wolf-fur mantle over both shoulders, a
    // laced dark brown leather jerkin with a cross strap, bracers over wraps, a kilt of leather strips over dark trousers, fur-topped
    // boots; a two-handed greataxe, a black forged head with a back spike on an ash haft ; an open war cap of iron plates with a narrow band of wolf fur, the face, tusks and ears free (no off-hand)
    reaver: { cls: 'reaver', people: 'orc', key: 'reaver', bare: 'orcwork',
      set: { helm: 'reaver_helm', weapon: 'reaver_axe', fit: { helm: { seat: { at: 0.088, room: 0.005, rim: [0.114, 0.12, -0.114, 0.0] }, w: 1, top: 0, shrink: 1, snout: 1, gap: 0.01, hem: 0.08, small: { shrink: 1 }, on: { dbwork: { at: 0.078, back: 0.27 } } },  weapon: { len: 1.4, grip: -0.18, two: 0.18, shape: [[-0.421, 0.66, -0.421], [0.42, 0.62, 0.42], [0.54, 1, 0.54]] } },
        // (the guard: the fists before the belt and the breastbone, the haft slanted up and out over the right shoulder's side, the
        // blade forward - the face clear; at: the right fist from its shoulder in arm lengths, dir: the haft's way, butt to head,
        // edge: the way the blade looks; all in the figure's own frame, x its left)
        pose: { idle: { hold: GUARD2 }, rest: { hold: GUARD2R } } } },
    // the Halfling Cutpurse (1.19 m: `h`, the body's own height; its gear in that body's metres): short chestnut curls, stubble, a
    // fitted dark leather jerkin with small iron buckles, a grey wool hood down on a short shoulder cape, a belt with pouches and a
    // sheathed knife, fingerless gloves, dark wool trousers, soft boots; a long dagger in the right hand and a plain dirk in the
    // left (DC3D's twin knives: the off-hand blade its offWpn); a close leather coif (the cloak's hood stays on the shoulders)
    purse: { cls: 'purse', people: 'halfling', key: 'purse', h: 1.19, bare: 'hlwork',
      set: { helm: 'purse_helm', weapon: 'purse_dagger', offhand: 'purse_dirk', fit: { helm: { w: 1.12, top: 0.012, shrink: 0.94, snout: 1, gap: 0.012, hem: 0.12, small: { w: 1.1, shrink: 0.92, top: 0.008 }, on: { gnwork: { dz: -0.012, sz: 1.08 }, tfwork: { w: 1.0 } } },  weapon: { len: 0.4, grip: 0.01, max: 0.44 }, offhand: { len: 0.3, grip: 0.01, max: 0.34 } }, pose: { idle: { w: { hand: [0, 0, 0.4] } } } } },   // (between blows the dagger stands beside his face, not before it)
    // the Gnome Pyromancer (1.085 m): white swept-back hair, a short white beard, large ears; a long ember-red wool robe with a charred
    // ragged hem under an open charcoal over-robe, a short padded mantle, a belt with pouches and vials, leather bracers, soft boots; a
    // gnarled blackened staff with an iron claw cage round a charred ember, its cracks glowing, and a pierced brass censer hung on a short chain from the
    // off hand (in place of DC3D's open tome: the arm hangs, the censer swings); an ember red wool hood with burnt edges
    pyro: { cls: 'pyro', people: 'gnome', key: 'pyro', h: 1.085, bare: 'gnwork',
      set: { helm: 'pyro_helm', weapon: 'pyro_staff', censer: 'pyro_censer', fit: { helm: { w: 1.34, top: 0.02, shrink: 0.94, snout: 1, dz: -0.014, sy: 1.05, gap: 0.014, hem: 0.12, small: { w: 1.26, shrink: 0.94, top: 0.012 }, on: { dbwork: { sy: 0.88, dz: 0, w: 1.25 }, base: { w: 1.44 }, tfwork: { w: 1.14 } } },  weapon: { len: 1.3, grip: 0.1, max: 1.78, foot: 0.325, shape: [[-0.325, 0.74, -0.325], [0.68, 0.74, 0.68], [0.78, 1, 0.78]], ember: [0, 0.875, 0], glow: [1.0, 0.2, 0.02], glowLo: 0.12, glowHi: 0.4 }, censer: { max: 0.33 } },
        // (the portrait: the weapon arm left as DC3D's idle holds it, the staff upright beside the body - the default rest tips the
        // weapon down and a 1.3 m staff then lay across the picture; framed on the body alone, so the tall staff does not shrink a
        // small figure in the frame)
        pose: { idle: { w: { hand: [0, 0, 0.5] } },   // (between blows the staff leans out, clear of his face)
          rest: { frame: 'body', o: { sh: [0.25, 0, 0.12], el: 0.3 } } } } },
    // the Dragonborn Lanternbearer (1.89 m: DC3D's dragonborn dcH 0.9288 against a man's 0.86 at 1.75 m): a reptile head with a short
    // snout, amber slit eyes and a low crest of bony spines over the skull (no tall horns), bronze-brown scales on the head, neck and
    // hands; a steel breastplate with a small gold sun disc and rounded pauldrons over mail sleeves, vambraces, a knee-length cream
    // linen surcoat skirt over a mail skirt, plate greaves and sabatons, a belt with a small brass lantern at the hip; a flanged steel
    // mace and a hand lantern of black iron and brass hung from the off hand by its tall handle (in place of DC3D's tome: the censer's pendulum,
    // its flame and panes glowing - an emissive, no light); an open helm of dark steel with a brass band and the sun at the brow
    lantern: { cls: 'lantern', people: 'dragonborn', key: 'lantern', h: 1.89, bare: 'dbwork',
      set: { helm: 'lantern_helm', weapon: 'lantern_mace', censer: 'lantern_relic', fit: { helm: { seat: { at: 0.085, room: 0.005, rim: [0.092, 0.115, -0.1, -0.01] }, w: 1, top: 0, shrink: 1, snout: 1, gap: 0.014, hem: 0.1, lip: 0.72, small: { shrink: 1 }, on: { lantern: { at: 0.078, back: 0.27 }, dbwork: { at: 0.078, back: 0.27 } } }, weapon: { len: 0.62, grip: 0.03, shape: [[0.25, 1, 0.25], [0.33, 0.7, 0.33], [0.597, 0.7, 0.53]] }, censer: { len: 0.44, d: 1.6, max: 0.46, lamp: true, glow: [0.95, 0.45, 0.13], glowLo: 0.2, glowHi: 0.75 } },
        // (the portrait: the lantern arm a little out from the skirt, or the lantern hangs behind it)
        pose: { rest: { w: { sh: [0.45, 0, 0.1], el: 0.5, hand: [2.2, 0, -1.0] }, o: { sh: [0.35, 0, -0.5], el: 0.3 } } } } }
  };
  // The other seven's four looks: the shape of tiers 4-6 is the design's own body and set, 1, 3 and 4 are its files under `<key><n>` (vow3, vow3_hammer ...).
  // Every shape starts from the design's pieces and fit; NEWFIT { body key: { set: { piece: file | null (not worn) }, fit: { piece: numbers over the design's }, stray?, headw?, skirt? } } is
  // where a new file gets its own numbers. (The Shieldwarden's are written out in his entry.)
  var NEWFIT = {
    // (the Hexbinder's circlets: rings on the skull under the horns, the rim their lower edge, no veil; the Bone Shroud's rides a little lower)
    hex1: { fit: { helm: { on: null, drape: null, at: 0.098, seat: { at: 0.098, room: 0.003, rim: [0.0788, 0.0778, -0.0793, -0.0139] } } } },
    hex3: { fit: { helm: { on: null, drape: null, at: 0.098, seat: { at: 0.098, room: 0.003, rim: [0.0791, 0.0786, -0.0827, -0.0151] } } } },
    hex4: { fit: { helm: { on: null, drape: null, at: 0.098, seat: { at: 0.098, room: 0.003, rim: [0.077, 0.0816, -0.0804, -0.0174] } } } },
    // (the Bloodreaver's axes were made with thin hafts, `shape: null`: the present one's redrawing is not theirs)
    reaver1: { fit: { weapon: { shape: null } } },
    reaver3: { fit: { weapon: { shape: null } }, skirt: 1 },
    reaver4: { fit: { weapon: { shape: null } }, skirt: 1 },
    // (the Lanternbearer: his three helms are seated on the skull as the present one; the stones of the last mace and the glass of the lanterns give off light)
    lantern1: { fit: { helm: { on: null, at: 0.085, back: 0.26, tip: -0.3, sy: 0.82, seat: { at: 0.062, room: 0.005, rim: [0.106, 0.106, -0.106, -0.062] } }, weapon: { len: 0.6, shape: null }, censer: { len: 0.4 } } },
    lantern3: { fit: { helm: { on: null, at: 0.08, back: 0.25, tip: -0.32, sy: 0.92, seat: { at: 0.062, room: 0.005, rim: [0.095, 0.108, -0.105, -0.03] } }, weapon: { len: 0.62, shape: null } } },
    lantern4: { fit: { helm: { on: null, at: 0.08, back: 0.25, tip: -0.3, seat: { at: 0.062, room: 0.005, rim: [0.102, 0.118, -0.118, -0.03] } }, weapon: { len: 0.64, shape: null, glow: [0.95, 0.42, 0.1], glowLo: 0.3, glowHi: 0.8 }, censer: { len: 0.46 } } },
    // (the Pyromancer's staffs: the shaft a little thinner, its wrap drawn down to where the fist holds it, the ember's own cracks glow - not the brass, which is darker than glowLo)
    pyro1: { fit: { weapon: { shape: [[-0.325, 0.8, -0.325], [0.19, 0.8, 0.02], [0.38, 0.8, 0.19], [0.75, 0.8, 0.75], [0.8, 1, 0.8]], ember: [0, 0.881, 0], glowLo: 0.1, glowHi: 0.35 } } },
    pyro3: { fit: { weapon: { shape: [[-0.325, 0.8, -0.325], [0.185, 0.8, 0.02], [0.365, 0.8, 0.19], [0.75, 0.8, 0.75], [0.8, 1, 0.8]], ember: [0, 0.881, 0], glowLo: 0.28, glowHi: 0.45 } } },
    pyro4: { fit: { weapon: { shape: [[-0.325, 0.8, -0.325], [0.24, 0.8, 0.05], [0.327, 0.8, 0.14], [0.75, 0.8, 0.75], [0.8, 1, 0.8]], ember: [0, 0.881, 0.02], glowLo: 0.28, glowHi: 0.45 }, censer: { glow: [1, 0.25, 0.03], glowLo: 0.25, glowHi: 0.5 } } },
    // (the Vowblade's caps and helms are seated on the skull; `shape: null`: the present hammer's and helm's own redrawing is not theirs)
    vow1: { fit: { helm: { seat: { at: 0.078, room: 0.006, rim: [0.126, 0.127, -0.127, -0.06] }, w: 1, top: 0, shrink: 1, snout: 1, gap: 0.008, hem: 0.09, shape: null, small: { shrink: 1 } }, weapon: { grip: 0.06, shape: null } } },
    vow3: { fit: { helm: { seat: { at: 0.078, room: 0.01, rim: [0.096, 0.12, -0.115, 0] }, w: 1, top: 0, shrink: 1, snout: 1, gap: 0.004, hem: 0.03, shape: null, small: { shrink: 1 } }, weapon: { grip: 0.05, shape: null } } },
    vow4: { fit: { helm: { seat: { at: 0.076, room: 0.013, rim: [0.104, 0.118, -0.104, 0.009] }, w: 1, top: 0, shrink: 1, snout: 1, gap: 0.003, hem: 0.05, shape: null, small: { shrink: 1 } }, weapon: { grip: 0.05, shape: [[0.2, 1.18, 0.2], [0.32, 1, 0.32]] } } },
    // (the Stalker's plain first cloak ends at the knee)
    stalker1: { fit: { cloak: { long: 0.82, give: 0.07, gap: 0.024 } } },
    // (the fourth's hangs further behind, off the wide leaf skirt)
    stalker4: { fit: { cloak: { open: 2, long: 1.04, axis: -0.07 } } },
    // the Cutpurse
    purse1: { fit: { weapon: { grip: 0.01 }, offhand: { grip: 0.01 } } },
    purse3: { skirt: 1, fit: { weapon: { grip: -0.03 }, offhand: { grip: -0.022 } } },
    purse4: { skirt: 1, fit: { weapon: { grip: -0.018 }, offhand: { grip: -0.018 } } }
  };
  (function () {
    for (var c in BODIES) {
      var d = BODIES[c]; if (d.shapes) continue; d.show = 4;
      d.shapes = [1, 2, 3, 4].map(function (n) {
        var key = n === 2 ? d.key : d.key + n, own = NEWFIT[key] || {}, s = { from: n * 3 - 2, key: key, set: { fit: {}, pose: d.set.pose, h: d.h || 1.75 } }, p, q;
        for (p in own) if (p !== 'set' && p !== 'fit') s[p] = own[p];
        for (p in d.set) if (typeof d.set[p] === 'string' && !(own.set && own.set[p] === null)) s.set[p] = own.set && own.set[p] || d.set[p].replace(d.key + '_', key + '_');
        [d.set.fit, own.fit].forEach(function (f) { for (p in f) { var o = s.set.fit[p] || (s.set.fit[p] = {}); for (q in f[p]) o[q] = f[p][q]; } });
        return s;
      });
    }
  })();
  // how each gear piece of a set fits (metres): the helm's width over the head's, the cape's width over the shoulders' and its
  // hem's height, the sword's length, the shield's height; a weapon's `two` (metres from the right fist down the haft to the left, or a DC3D blow name: 'chop2', 'cleave2') holds it
  // in both hands with DC3D's own two-hand pose and that blow (a number: the chop), the left hand put on the art's own haft (offHand)
  // helm: `closed` (no face opening: the whole head, tusks, snout and hair, is kept inside the steel), `snout` how much of a muzzle
  // past the brim of an open helm is left; `small` a short body's own numbers (SMALL_H); `max` a held piece's longest, real metres;
  // a helm's `gap`: how far inside its shell the head is kept (metres: a hood that hangs down to the neck, which bends in it);
  // a helm's `seat` { at: how far under the points' top its rim lies, room: off the skull, rim: the art's own rim [half its inner width, its inner front, its inner back, its height] }: a cap or circlet sized by the skull itself;
  // a helm's `drape`: the art's height under which it is cloth, laid on the hair and collar behind; `at`: the seat's own for one body, `back`: how far before the back of a snouted head it reaches;
  // a helm's `lip`: a neck guard that flares out: how far in of its edge that hair is led, or the straight way to it cut through the hollow of the steel;
  // a helm's `hem`: long hair (free 2) comes out from under it behind: the hair so many metres over its hem makes the slope out to it;
  // a helm's `keep`: what stands further than this out of it (metres: horns through a circlet) is left out, not drawn in;
  // a helm's `sy` `sz` its height and depth over its width's scale, `dz` forward (metres), `tip` turned back (< 0) or down over the brow
  // (radians), `on` { body key: its own numbers there }: a head with horns, a crest or a tight knot of hair
  // `shape` [[art y, width factor, new y] ...]: a piece's profile redrawn along its height (a thinner haft, a smaller head)
  var FIT = { helm: { w: 1.32, top: 0.02, shrink: 0.9, small: { w: 1.1, shrink: 0.75, top: 0.012 } }, cape: { w: 1.7, hem: 0.36, gap: 0.018 }, weapon: { len: 1.02, grip: 0.035 }, shield: { h: 0.78, small: { h: 0.64 } },
    // a cloak's own body (metres: `sh` its shoulder joints apart, `neck` its neck joint's height), how far it stands off what it lies on (`gap`), how far it
    // gives way before the body is drawn in under it (`give`), its axis behind the neck, the opening's half angle behind the arms, the net's top
    // under the neck, the hair's height over it; a raised hood: room round the skull, the crown's, set back, the skull at its widest, the head's size in it
    cloak: { sh: 0.33, neck: 1.45, gap: 0.012, give: 0.03, axis: 0.02, open: 1.75, hang: 0.13, hair: 0.004, room: 0.05, crown: 0.035, back: 0, skull: 0.18, shrink: 0.94, snout: 0.85, long: 1.09 },
    // an off-hand blade's length and grip (DC3D's offWpn frame: as the weapon's)
    offhand: { len: 0.3, grip: 0.03 },
    // a bow's length tip to tip, its brace (how far the string stands behind the grip, over the length) and the extra bend at a
    // full draw (a share of the brace, or `draw` over the length: a bow drawn strung in its art has no brace of ours); `nock`: how far
    // out along the half length the string is tied (a recurve's below its tips); an arrow's length (`arrow`, metres: set.arrow); a quiver's height (arrows in) and its gap off the back
    bow: { len: 1.45, brace: 0.11, flex: 0.5, nock: 1 }, quiver: { h: 0.7, gap: 0.01 },
    // a book held in the off hand: its height, and its place in the hand's frame (pos metres from the fist, rot radians x y z)
    book: { h: 0.27, pos: [0, 0, 0], rot: [0, 0, 0] },
    // a censer hung from the off hand: its length ring to foot (the art's origin its ring), and its pendulum (a weight on a chain in
    // the world, whatever the arm does: d: damping a second, lean: the furthest it swings from hanging straight down, radians);
    // lamp: it gives light (scene3d's lantern light at its middle)
    censer: { len: 0.28, d: 1.8, lean: 0.48 } };
  // a head's own width over its points' (the Dragonborn's jaw spines stand out at its sides: a helm fits the skull, the spines lie under it), and how far
  // the skull's middle lies behind the points' (its snout; metres);
  // and how much higher a hat sits on it (a share of the head's height: a man's hat came down over its eyes), set back from the snout by a share of its depth and tipped back off it (radians);
  // and how much lower a helm sits than the points' top (metres: a hair bun is pressed down under it),
  // and [how far below the points' top, how far before their back (metres)]: what hangs behind there - braids - is pressed to the nape under a helm
  var HEADW = { dbwork: [0.8, 0.045, 0.2, 0.2, -0.4], lantern: [0.8, 0.045, 0.2, 0.2, -0.4],
    // (the Half-Orc's pointed ears stand out at the sides, his bun behind: the skull is narrower than the points and lies forward of their middle)
    reaver: [0.8, -0.021, 0, 0, 0, 0.028, [0.095, 0.055]], orcwork: [0.8, -0.021, 0, 0, 0, 0.028, [0.095, 0.055]],
    // (the Wood Elf's long ears stand out at the sides, her crown braid on top)
    elfwork: [0.87, 0, 0, 0, 0, 0.016] };
  // the bodies whose long skirts swing (skirt(): four panels hung at the waist)
  var STRAY = { lantern: 0.21, hex: 0.27, warden: 0.33, vow: 0.4 };
  var SKIRTS = { hex: 1, pyro: 1, lantern: 1, stalker: 1 };
  // a set's own stance over DC3D's clips (radians, blended in over 0.15 s): `idle` while the figure idles, walks or flinches in a
  // fight, `rest` in the portraits (the weapon held low and the face clear). w: the weapon arm (a bow's: the left), o: the other arm;
  // sh [x, y, z] a turn of the shoulder and hand [x, y, z] a turn of the fist (and what it holds), both about the joint in the
  // figure's own frame: x > 0 pitches forward and down (a weapon's head toward the foe, an arm back and down), z > 0 rolls outward
  // (mirrored for the left), y yaws; el straightens the elbow by that much
  // (`rest`: the weapon arm down, the wrist dropped so the point is before the feet; `shield`: that arm - the shield upright at the shoulder's
  // side, under the chin)
  var POSE = { rest: { w: { sh: [0.45, 0, 0.18], el: 0.5, hand: [1.1, 0, -0.45] }, o: { sh: [0.35, 0, 0.1], el: 0.3 }, shield: { sh: [0.75, -0.7, 0.1], el: -0.46 } } };
  function design(cls) { for (var k in BODIES) if (BODIES[k].cls === cls) return BODIES[k]; return null; }
  // ---- looks by tier
  var SHAPE = {}, OWNER = {};   // body key -> { d: the class's design, s: its shape }; art file name -> the class whose piece it is (finish3d.js dyes by it)
  (function () { for (var k in BODIES) { var d = BODIES[k]; d.shapes.forEach(function (s) { SHAPE[s.key] = { d: d, s: s }; OWNER[s.key] = d.cls; names(s.set).forEach(function (n) { OWNER[n] = d.cls; }); }); } })();
  // a table's entry for a body: the shape's own number, the key's, else that of the class's design
  function perBody(tab, key, own) { var q = SHAPE[key]; return q && q.s[own] !== undefined ? q.s[own] : tab[key] !== undefined ? tab[key] : q ? tab[q.d.key] : undefined; }
  function shapeAt(cls, tier) { var d = design(cls), o = null; if (d) d.shapes.forEach(function (s) { if (!o || (tier || 1) >= s.from) o = s; }); return o; }
  function showTier(cls) { var d = design(cls); return d && d.show || 1; }
  // files that were asked for and are not there (told once): the class's nearest shape that has the piece stands in
  var MISS = {}, MISSN = 0, SETS = {}, TOLD = [];
  function missing(name) {
    if (MISS[name]) return; MISS[name] = true; MISSN++;
    if (SHAPE[name] || OWNER[name]) TOLD.push(name); if (TOLD.length === 1) setTimeout(function () { console.info('AFKBody: no art yet for ' + TOLD.slice(0, 4).join(', ') + (TOLD.length > 4 ? ' and ' + (TOLD.length - 4) + ' more' : '') + ' (art/heroes/): the nearest shape stands in, now and for any other'); }, 1500);
  }
  function nearest(d, s, has) { var i = d.shapes.indexOf(s), o = null, bd = 99; d.shapes.forEach(function (q, j) { var w = Math.abs(j - i) + (j < i ? 0.5 : 0); if (has(q) && w < bd) { bd = w; o = q; } }); return o; }
  function realKey(key) { var q = SHAPE[key]; if (!q || !MISS[key]) return key; var s = nearest(q.d, q.s, function (e) { return !MISS[e.key]; }); return s ? s.key : key; }
  function pick(spec, work) {
    var d = spec && design(spec.cls); if (!d) return null;
    var c = !work && spec.gear && spec.gear.chest; if (!c) return d.bare;
    return realKey(shapeAt(spec.cls, c.tier).key);
  }
  // the pieces of a hero in shapes: each from the shape of its own item's tier (a head or off-hand slot left empty: no piece, nothing to load; no chest:
  // the cape of the class's best-known look), kept by their names so that a set stays one object
  function gearSet(spec, work) {
    if (!spec || work) return null; var d = design(spec.cls); if (!d) return null;
    var g = spec.gear || {}, o = { fit: {}, pose: d.set.pose, h: d.h || 1.75 }, slot = { helm: g.head, shield: g.offhand, offhand: g.offhand, book: g.offhand, censer: g.offhand, weapon: g.weapon || {}, bow: g.weapon || {}, arrow: g.weapon || {}, quiver: g.offhand || {}, strap: g.offhand || {} };
    ['helm', 'cape', 'cloak', 'hoodUp', 'hoodDown', 'weapon', 'bow', 'arrow', 'quiver', 'strap', 'shield', 'offhand', 'book', 'censer'].forEach(function (p) {
      var it = p in slot ? slot[p] : g.chest || { set: d.set }; if (!it) return;
      var s = it.set ? { set: d.set } : shapeAt(spec.cls, it.tier); if (!s.set[p]) return;
      if (MISS[s.set[p]]) s = nearest(d, s, function (e) { return e.set[p] && !MISS[e.set[p]]; }) || s;
      o[p] = s.set[p]; if (s.set.fit && s.set.fit[p]) o.fit[p] = s.set.fit[p];
    });
    var id = names(o).join(); return SETS[id] || (SETS[id] = o);
  }
  function setOf(key) { var q = SHAPE[key]; return q && q.s.set || null; }
  // the head slot's switch (looks only): what a class has for the head - 'hood' (its set's cloak: up or down whatever is worn), 'helm' (shown or
  // hidden while a head piece is worn), null - and whether it is on (v: the hero's own choice; none yet: a helm shown, a hood down)
  function headgear(cls) { var d = design(cls), s = d && d.set; return s ? (s.hoodUp ? 'hood' : s.helm ? 'helm' : null) : null; }
  function headOn(cls, v) { return v == null ? headgear(cls) !== 'hood' : !!v; }
  // the height (metres) of the body a set was made for: its gear's sizes are that body's metres (1.75 unless the design says `h`)
  function setH(set) { if (set && set.h) return set.h; for (var k in BODIES) if (set && BODIES[k].set === set) return BODIES[k].h || 1.75; return 1.75; }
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
      if (!ST[nm] && MISS[path]) ST[nm] = 'none';   // (asked for already, by the portraits or the scene)
      if (!ST[nm] && typeof document !== 'undefined') {
        ST[nm] = 'loading'; PEND++;
        var s = document.createElement('script'); s.src = 'art/heroes/' + path + '.js'; s.async = true;
        s.onload = function () { ST[nm] = window.AFKArt && window.AFKArt[nm] ? 'ok' : 'bad'; if (ST[nm] === 'bad') missing(path); PEND--; onChange(path); settle(); };
        s.onerror = function () { ST[nm] = 'none'; missing(path); PEND--; onChange(path); settle(); };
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
    // how much of each point the forearms, shins and feet carry (boots and bracers)
    function limbs(d) {
      var si = b64(d.si, Uint8Array), sw = b64(d.sw, Uint8Array), on = d.hosts.map(function (h) { return /^(el|knee|ankle)/.test(h) ? 1 / 255 : 0; }), o = new Float32Array(si.length / 4);
      for (var i = 0; i < si.length; i++) o[i >> 2] += sw[i] * on[si[i]]; for (i = 0; i < o.length; i++) o[i] = Math.min(1, o[i]);
      return o;
    }
    // a mesh in the figure's frame: metres x k (k: the figure's units per metre; 1 for the gear, scaled by its node)
    // (a generator, a step a costly part: `attach` below makes a body over several frames when it is out of sight)
    function geo(nm, d, k, skin) { return whole1(geoG(nm, d, k, skin)); }
    function whole1(g) { for (var r = g.next(); !r.done;) r = g.next(); return r.value; }
    function* geoG(nm, d, k, skin) {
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
      faceOut(g); if (skin) yield;
      if (d.tex && d.tex.mask && window.AFKFinish) window.AFKFinish.edges(T, g, 1 / k, skin && limbs(d)); if (skin) yield;
      // the fingers: found in the mesh, their bones and weights (hands3d.js; metres of the body file)
      if (skin && window.AFKHands) {
        var pm = new Float32Array(nv * 3); for (i = 0; i < pm.length; i++) pm[i] = pos[i] / k;
        try { g.userData.hands = window.AFKHands.build(T, { pos: pm, index: g.index.array, si: g.attributes.skinIndex.array, sw: g.attributes.skinWeight.array, joints: d.joints, hosts: d.hosts, h: d.h || 1.75, wide: /^hero_(base|gnwork)$/.test(nm) }); }   // (wide: thumbs joined high to the palm)
        catch (e) { console.warn('AFKHands ' + nm + ': ' + (e && e.message || e)); }
        yield;
      }
      // the twist and half-way joints: their weights from the file's own (twist3d.js)
      if (skin && window.AFKTwist) { try { window.AFKTwist.weights(g, d, nm.slice(5), k); } catch (e) { console.warn('AFKTwist ' + nm + ': ' + (e && e.message || e)); } }
      g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
      return GEO[id] || (GEO[id] = g);   // (two figures of one body made side by side: the first one's)
    }
    // the triangles wound the way their normals point (the warden's cape sheet came the other way round: three takes a two-sided sheet's far side by
    // the winding and turned its normals about - from behind it was lit as if from inside, in black patches along the folds, and from the
    // front the rim light behind it made its dark red pink)
    function faceOut(g) {
      var p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, bad = 0, all = 0, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), i;
      for (i = 0; i + 2 < ix.length; i += 3 * Math.max(1, Math.floor(ix.length / 6000))) {
        A.fromBufferAttribute(p, ix[i]); B.fromBufferAttribute(p, ix[i + 1]).sub(A); C.fromBufferAttribute(p, ix[i + 2]).sub(A);
        all++; if (B.cross(C).dot(A.fromBufferAttribute(n, ix[i])) < 0) bad++;
      }
      if (bad > all * 0.7) for (i = 0; i < ix.length; i += 3) { var t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    }
    // points at the belt and the skirt that the A-pose's hanging hands lent some weight to (the lantern at the Lanternbearer's hip was
    // drawn out to a spike up to the raised arm in a cast): further than STRAY from the forearm's line, that weight goes to the hips, or
    // above the waist to the chest. (metres of a 1.75 m body: each body's gap between its sleeve and its strays)
    function unstray(key, d, g, k) {
      var lim = perBody(STRAY, key, 'stray'); if (!lim) return; lim *= (d.h || 1.75) / 1.75;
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
      t.anisotropy = 8; PEND++; t.userData = { nm: nm };
      img.onload = function () { t.needsUpdate = true; t.userData.ok = true; PEND--; onChange(nm); settle(); };
      img.onerror = function () { t.userData.ok = true; PEND--; settle(); };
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
      if (nm.slice(0, 5) === 'hero_') { m.side = T.DoubleSide; m.shadowSide = T.BackSide; }   // (a coat's collar seen from inside, past the neck: clothes are one skin thick there, and the forest showed through)
      var tint = new T.Color(opt.noTint ? '#ffffff' : METAL_TINT[i]);
      if (mr) { m.roughnessMap = mr; m.metalnessMap = mr; m.metalness = opt.metal || 0.62; m.roughness = opt.noTint ? 1 : METAL_ROUGH[i] * (opt.rough || 1); }
      // (the map's R: 1 takes the tier's tint, 0 is metal of its own colour - brass)
      // (opt.glow [r, g, b]: the piece's bright texels - a lantern's flame and lit panes - give off that light; an emissive only, no
      // light of its own: a new point light would change every program's light count and rebuild them all)
      var tintOn = !!(mr && !opt.noTint), glow = opt.glow ? new T.Color(opt.glow[0], opt.glow[1], opt.glow[2]) : null;
      // (tex.eyes: irises on black, given off faintly - the Tiefling's; its own uniform, so the hurt flash's emissive stays the body's)
      var eyes = tex(nm, d, 'eyes', true);
      // (a finish mask: the tier's own metal, trim and dye in place of the tint)
      var mask = window.AFKFinish ? tex(nm, d, 'mask', false) : null, own = OWNER[nm.slice(5)], fin = mask && window.AFKFinish.get(window.AFKFinish.famOf(nm.slice(5), own), tier, own), finish = null;
      if (fin) { tintOn = false; m.roughness = 1; finish = window.AFKFinish.apply(T, m, { fin: fin, mask: mask, glow: tex(nm, d, 'glow', false), lum: d.tex.lum, box: d.box, unit: opt.unit }); }
      if (tintOn || glow || eyes || finish) {
        m.onBeforeCompile = function (sh) {
          if (finish) finish(sh);
          var pre = '', fs = sh.fragmentShader;
          if (tintOn) {
            sh.uniforms.uTint = { value: tint }; pre += 'uniform vec3 uTint;\n';
            fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint, texture2D(metalnessMap, vMetalnessMapUv).b * smoothstep(0.55, 0.85, texture2D(metalnessMap, vMetalnessMapUv).r));');
          }
          if (glow) {
            sh.uniforms.uGlow = { value: glow }; pre += 'uniform vec3 uGlow;\n';
            fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float afkPane = smoothstep(' + (opt.glowLo || 0.45).toFixed(3) + ', ' + (opt.glowHi || 0.8).toFixed(3) + ', dot(' + (finish ? 'sampledDiffuseColor.rgb * (1.0 - fAll)' : 'diffuseColor.rgb') + ', vec3(0.299, 0.587, 0.114))); totalEmissiveRadiance += uGlow * afkPane;');   // (a finish: only what it leaves in its own colours glows)
          }
          if (eyes) { sh.uniforms.uEyes = { value: eyes }; pre += 'uniform sampler2D uEyes;\n'; fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += texture2D(uEyes, vMapUv).rgb * 1.0;'); }
          sh.fragmentShader = pre + fs;
        };
        m.customProgramCacheKey = function () { return 'afkbody-' + (tintOn ? 'tint' : '') + (finish ? 'fin' : '') + (eyes ? 'eyes' : '') + (glow ? '-glow' + (opt.glowLo || 0.45) + '-' + (opt.glowHi || 0.8) : ''); };
      }
      // (what gives off light of its own gets the picture's glow; the eyes a hint of it)
      if ((glow || eyes || finish) && window.AFKPost) window.AFKPost.shine(m, window.AFKFinish.SHINE, [finish ? window.AFKFinish.OWN : 0, glow ? 'uGlow * afkPane * 0.7' : 0, eyes ? 'texture2D(uEyes, vMapUv).rgb * 0.25' : 0].filter(Boolean).join(' + '));
      m.userData.tint = tint; m.userData.glow = glow; m.userData.afkBody = true; m.userData.nm = nm; USE[nm] = (USE[nm] || 0) + 1;
      return m;
    }
    // A class's shapes are many files: one that nobody has worn for a while gives the card its pictures and points back (they are sent
    // again when it is put on: the decoded files stay)
    var USE = {}, IDLE = {}, swept = 0, KEEPS = 20000;
    function free(m) { var nm = m.userData.nm, o = OWNER[nm && nm.slice(5)]; m.dispose(); if (!nm || !USE[nm]) return; if (!--USE[nm] && o) IDLE[nm] = performance.now(); }
    function sweep() {
      var now = performance.now(); if (now - swept < 1000) return; swept = now;
      for (var nm in IDLE) { if (USE[nm]) { delete IDLE[nm]; continue; } if (now - IDLE[nm] < KEEPS) continue; delete IDLE[nm]; for (var a in TEX) if (TEX[a] && a.indexOf(nm + ':') === 0) TEX[a].dispose(); for (var b in GEO) if (b.indexOf(nm + ':') === 0 || b.indexOf(nm + '~') === 0) (GEO[b].g || GEO[b]).dispose(); }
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
    function* attach(fig, key, opt) {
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
      var g = yield* geoG('hero_' + key, d, kb, true); if (!g) return null; yield;
      // (the finger bones, under the hand bones, where the mesh has its knuckles)
      var HD = g.userData.hands; if (HD) HD.bones.forEach(function (q) { var b = new T.Bone(), pb = bones[q.parent]; b.name = 'afkBody:' + q.name; b.position.copy(inP(pb, V3.fromArray(q.at).multiplyScalar(kb))); pb.add(b); b.updateMatrixWorld(true); bones.push(b); });
      // (the twist and half-way bones, numbered after those: twist3d.js; B.bones stays the hosts and the fingers)
      var TW = window.AFKTwist && g.userData.twist ? window.AFKTwist.attach(T, g, { host: host, fo: fo }) : null; if (TW) window.AFKTwist.use(g, window.AFKTwist.on(key));
      var mesh = new T.SkinnedMesh(g, material('hero_' + key, d, opt.chest, d.hair ? { side: T.DoubleSide, unit: 1 / kb } : { unit: 1 / kb }));   // (long hair: sheets of it seen from inside)
      mesh.name = 'afkBody:' + key; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.afkOwn = true;
      fo.add(mesh); mesh.updateMatrixWorld(true);
      mesh.bind(new T.Skeleton(TW ? bones.concat(TW.bones) : bones), mesh.matrixWorld);
      var B = { n: ++ATTN, twist: TW, key: key, sig: sig(key, opt), e: E, mesh: mesh, bones: bones, gear: [], mats: [mesh.material], cape: null, shown: {}, hands: [null, null] };
      if (HD) for (var i1 = 0; i1 < HD.sides.length; i1++) { yield; B.hands[i1] = handOf(HD.sides[i1], i1, { A: i1 ? Al : Ar, bones: bones, hosts: d.hosts, kb: kb, unit: unit, inP: inP, fo: fo }); }
      yield;
      B.hands.forEach(function (H, i) { if (H) r.afkGripY[i] = Math.min(-0.03, H.neutral.c.y); }); r.afkHands = handApi(B);
      // (the middle of what each fist holds, or would, in the hand joint's frame)
      r.afkFist = function (i) { var H = B.hands[i]; return H ? (H.work || H.hold || H.neutral).c.clone() : B.lump && B.lump[i] ? B.lump[i].clone() : new T.Vector3(0, r.afkGripY[i], 0); };
      B.lump = [Ar, Al].map(function (A, i) { return B.hands[i] || !HD ? null : A.hand.worldToLocal(fo.localToWorld(V1.copy(J[i ? 'handL' : 'handR']))).clone(); });   // (an unread hand's fist: the landmark)
      if (fig.afkWork && fig.afkWork.r === r) { fig.afkWork.gR.position.y = r.afkGripY[0]; fig.afkWork.gL.position.y = r.afkGripY[1]; }
      // the body's own head (the points the head bone carries, in the head joint's frame, as bound): work3d seats its hats on it - DC3D's
      // own head mesh, hidden inside, is smaller and lower than a crested or long-haired head (the Dragonborn's cap sat over its eyes)
      var HW = perBody(HEADW, key, 'headw'), hb0 = headBox(d, mesh, r); if (hb0) { r.afkHeadBox = [hb0.min.x, hb0.min.y, hb0.min.z, hb0.max.x, hb0.max.y + (hb0.max.y - hb0.min.y) * (HW ? HW[2] : 0), hb0.max.z - (hb0.max.z - hb0.min.z) * (HW ? HW[3] : 0)]; B.headBoxOf = r; } r.afkHatTip = HW ? HW[4] : 0;
      // (the head's points and their share of the head bone, with the way from the bound body to the head joint: tuckHead works from these)
      var fr0 = freeOf(d), hi0 = d.hosts.indexOf('head'), si0 = g.attributes.skinIndex, sw0 = g.attributes.skinWeight, hw0 = [];
      for (var v0 = 0; v0 < si0.count; v0++) { var hq = 0; for (var j0 = 0; j0 < 4; j0++) if (si0.getComponent(v0, j0) === hi0) hq += sw0.getComponent(v0, j0); if (hq > 0.05 && !(fr0 && fr0[v0] === 1)) hw0.push([v0, Math.min(1, hq), !!fr0 && fr0[v0] === 2]); }
      B.headSkin = { g: g, w: hw0, head: r.head, toHead: new T.Matrix4().copy(r.head.matrixWorld).invert().multiply(mesh.matrixWorld), shrink: function () { return B.headBone ? B.headBone.scale.x : 1; } };
      r.afkTuck = function (obj) { if (!(B.shown && B.shown.helm)) tuckHead(B, obj, { gap: 0.012 * kb, low: 0.12 }); };   // (work3d's hats)
      // (the head's points in the head joint's frame, for a hat's brim)
      r.afkHeadPts = function () { var o = [], pa9 = g.attributes.position; hw0.forEach(function (e) { if (e[1] > 0.6) o.push(new T.Vector3().fromBufferAttribute(pa9, e[0]).applyMatrix4(B.headSkin.toHead)); }); return o; };
      if (perBody(SKIRTS, key, 'skirt')) skirt(B, { r: r, fo: fo, k: kb, J: J, d: d, mesh: mesh, Lr: Lr, Ll: Ll });
      // the set's gear
      var ctx = { chest: opt.chest, g: g, fig: fig, r: r, fo: fo, k: k, kb: kb, real: (E.dcH || 0.86) / UPM, J: J, d: d, mesh: mesh, bones: bones, key: key, unit: unit, Ar: Ar, Al: Al, Lr: Lr, Ll: Ll };
      r.afkApron = function (g0, mats) { return wearApron(B, ctx, g0, mats); }; yield;
      var own = new Set();
      B.set = set || null;
      if (set) {
        ctx.set = set;
        if (set.helm && opt.helm && opt.headOn) wearHelm(B, ctx, set.helm, opt.head); yield;
        if (set.cape && opt.cape) { wearCape(B, ctx, set.cape); yield; }
        if (set.cloak) { yield* wearCloak(B, ctx, set, opt.headOn); yield; }
        if (set.weapon && r.weapon) { if (holdIn(B, ctx, set.weapon, r.weapon, 'weapon', opt.weapon)) own.add(r.weapon); yield; }
        if (set.shield && r.shield) { if (holdIn(B, ctx, set.shield, r.shield, 'shield', opt.offhand)) own.add(r.shield); yield; }
        if (set.offhand && r.offWpn) { if (holdIn(B, ctx, set.offhand, r.offWpn, 'offhand', opt.offhand)) own.add(r.offWpn); }
        yield; if (set.bow && r.bowPiv) { holdBow(B, ctx, set.bow, opt.weapon); yield; }
        if (set.quiver && r.quiver) { if (wearQuiver(B, ctx, set.quiver, opt.offhand)) own.add(r.quiver); }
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
      if (r.grip2) { r.g2 = null; r.g2arm = null; } yield;
      if (B.haft && B.hands[1]) { var Hh = B.haft, off = Hh.y - Hh.m.position.y; B.hands[1].hold = gripOn(B.hands[1], [[Hh.m.geometry, scaled(Hh.m.scale.x * unit(r.weapon) / kb, off / Hh.m.scale.x)]], null); }
      // (a shield's strap; whatever DC3D gives a class with no art of ours)
      if (B.hands[1] && !B.hands[1].hold && r.shield && r.shield.isObject3D) B.hands[1].hold = gripRod(B.hands[1], 0.011);
      if (B.hands[0] && !B.hands[0].hold && r.weapon && !r.bowPiv) B.hands[0].hold = gripRod(B.hands[0], 0.014, true);
      if (B.hands[1] && !B.hands[1].hold && r.offWpn) B.hands[1].hold = gripRod(B.hands[1], 0.012);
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
    // a falling figure is held up only by what is drawn: DC3D lifts it by the lowest point of every visible mesh, and its own robe (a stiff cone nobody sees),
    // its cape (which shows itself again each frame: so an empty box of its own besides) and a lantern hanging from the fist (it keeps off the ground by itself) held
    // the dead of most classes 20 cm and more in the air
    function downHid(B, down, dt) {
      if (down === !!B.down) { if (down) { waist(B); rest(B, dt); } return; } B.down = down; if (down) fallOn(B); else fallOff(B);
      B.e.holder.traverse(function (m) {
        if (!down) { fallEnd(m); return; }
        if (m.isMesh && !m.isSkinnedMesh && (m.userData.afkHid || B.censer && m.parent === B.censer.g)) { m.boundingBox = new T.Box3(); m.userData.afkBox = true; }
        if (!m.isMesh || !m.userData.afkHid || m.userData.afkOwn || !m.visible) return;
        var own = false; m.traverse(function (q) { if (q.userData.afkOwn) own = true; }); if (!own) { m.visible = false; m.userData.afkFall = true; }
      });
    }
    function fallEnd(m) { var u = m.userData; if (u.afkBox) { delete m.boundingBox; u.afkBox = false; } if (u.afkFall) { m.visible = true; u.afkFall = false; } }
    function unseen(node) { if (node) node.traverse(function (m) { if ((m.isMesh || m.isSprite || m.isPoints) && !m.userData.afkOwn && m.layers.mask !== 1 && m.visible) { m.visible = false; m.userData.afkUnseen = true; } }); }
    function sig(key, o) { return (window.__afkNoTwist ? '~' : '') + key + '|' + [o.chest, o.head, o.weapon, o.offhand, o.helm ? 1 : 0, o.cape ? 1 : 0, o.headOn ? 1 : 0].join(',') + '|' + (o.set === undefined ? '-' : names(o.set).join(',')); }
    // a rigid gear piece: its mesh in metres under a node, scaled to the node's units
    function piece(B, name, tier, opt) {
      var d = gdata(name); if (!d) return null;
      var G0 = shaped('gear_' + name, d, opt && opt.shape), m = new T.Mesh(G0.g, material('gear_' + name, d, tier, opt));
      m.name = 'afkGear:' + name; m.castShadow = m.receiveShadow = true; m.userData.afkOwn = true;
      B.gear.push(m); B.mats.push(m.material);
      return { m: m, d: d, box: G0.box };
    }
    // ---------------------------------------------------------------- the hands (hands3d.js found the fingers; here they hold things)
    // one hand of this figure: its frame in the hand joint (a: across the palm toward the thumb, d: toward the fingers, n: out of the palm;
    // o: the knuckles' middle), its finger bones, the pose at ease and a plain rod's grip (`neutral`: where the fist is)
    function handOf(M, i, o) {
      if (!M.ok) return null;
      var j = o.A.hand, side = i ? 1 : -1, H = { i: i, M: M, joint: j, bone: o.bones[o.hosts.indexOf('hand' + side)], elb: o.bones[o.hosts.indexOf('el' + side)], fb: o.bones.slice(M.first, M.first + 15), mu: o.kb / o.unit(j), kb: o.kb };
      o.fo.getWorldQuaternion(Q1).invert(); H.qh = j.getWorldQuaternion(new T.Quaternion()).premultiply(Q1); H.qi = H.qh.clone().invert();
      ['a', 'd', 'n'].forEach(function (q) { H[q] = new T.Vector3().fromArray(M.frame[q]).applyQuaternion(H.qi); });
      H.o = o.inP(j, V3.fromArray(M.frame.o).multiplyScalar(o.kb));
      H.ease = handPose(H, window.AFKHands.relax(M)).q; H.neutral = gripRod(H, 0.014);
      H.hold = null; H.work = null; H.cache = {};
      H.fb.forEach(function (b, q) { b.quaternion.copy(H.ease[q]); });
      return H;
    }
    // a pose of hands3d in this hand's bones; c: the middle of the thing held, in the hand joint's frame
    function handPose(H, P) {
      var o = { q: P.q.map(function (q) { return new T.Quaternion(q[0], q[1], q[2], q[3]).premultiply(H.qi).multiply(H.qh); }), pose: P };
      if (P.at) o.c = H.o.clone().addScaledVector(H.d, P.at[0] * H.mu).addScaledVector(H.n, P.at[1] * H.mu).addScaledVector(H.a, P.y * H.mu);
      return o;
    }
    // (a grip is worked out once a mesh and piece: the figure is stood up again and again)
    function keep(H, key, f) { var m = H.M.memo || (H.M.memo = {}); return m[key] || (m[key] = f()); }
    function gripRod(H, r, drops) {
      var c = []; r *= H.M.k; for (var i = 0; i < 12; i++) c.push([r * Math.cos(i * Math.PI / 6), r * Math.sin(i * Math.PI / 6)]);
      var o = handPose(H, keep(H, 'rod' + r.toFixed(5), function () { return window.AFKHands.grip(H.M, function () { return c; }); })); o.drops = !!drops; o.r = r; return o;
    }
    function scaled(k, y0) { return new T.Matrix4().makeTranslation(0, -y0 * k, 0).multiply(new T.Matrix4().makeScale(k, k, k)); }
    // the cross-sections of a held piece: list [[geometry, matrix to the thing's frame (metres of the body file, its handle along +Y, held at the
    // origin)] ...]; d and n: the hand's ways in that frame. Between two places the slimmer cut counts (a finger beside a guard or a collar)
    function cutter(list, d, n, ym) {
      var bins = {}, v = [new T.Vector3(), new T.Vector3(), new T.Vector3()], y0 = 1e9, y1 = -1e9, memo = {};
      list.forEach(function (e) {
        var pa = e[0].attributes.position, ix = e[0].index, N = ix ? ix.count : pa.count;
        for (var i = 0; i + 2 < N; i += 3) {
          var t = []; for (var q = 0; q < 3; q++) { v[q].fromBufferAttribute(pa, ix ? ix.getX(i + q) : i + q).applyMatrix4(e[1]); t.push(v[q].y, v[q].dot(d), v[q].dot(n)); }
          var lo = Math.min(t[0], t[3], t[6]), hi = Math.max(t[0], t[3], t[6]); if (lo > 0.13 || hi < -0.13) continue;
          y0 = Math.min(y0, lo); y1 = Math.max(y1, hi); t.push(lo, hi); for (var b = Math.floor(lo * 200); b <= Math.floor(hi * 200); b++) (bins[b] = bins[b] || []).push(t);
        }
      });
      var cut = function (y) {
        var P = []; (bins[Math.floor(y * 200)] || []).forEach(function (t) { if (t[9] > y || t[10] < y) return; for (var q = 0; q < 3; q++) { var a = q * 3, b = (q + 1) % 3 * 3; if ((t[a] > y) === (t[b] > y)) continue; var u = (y - t[a]) / (t[b] - t[a]); P.push([t[a + 1] + (t[b + 1] - t[a + 1]) * u, t[a + 2] + (t[b + 2] - t[a + 2]) * u]); } });
        if (P.length < 3) return null; var h = window.AFKHands.thin(window.AFKHands.hull(P), 10), s = 0; for (var i = 0; i < h.length; i++) s += Math.hypot(h[i][0] - h[(i + 1) % h.length][0], h[i][1] - h[(i + 1) % h.length][1]);
        h.round = s; return h;
      };
      // (the handle's own stretch round the grip: up to where it swells into a head, a guard or a blade; a finger past that takes its last cut)
      var ends = [-1, 1].map(function (g) { var least = 1e9, at = 0; for (var q = 0; q <= 25; q++) { var h = cut(g * q * 0.004); if (!h) { if (q > 2) break; continue; } if (h.round > 1.7 * least) break; least = Math.min(least, h.round); at = q * 0.004; } return g * at; });
      y0 = Math.max(y0, ends[0]); y1 = Math.min(y1, ends[1]);
      return function (y) {
        var k = Math.round(Math.max(Math.min(0, y0 + 0.003), Math.min(Math.max(0, y1 - 0.003), y - ym)) * 500); if (memo[k]) return memo[k];
        var b = null; for (var q = -1; q < 2; q++) { var h = cut(k / 500 + q * 0.004); if (h && (!b || h.round < b.round)) b = h; }
        for (var s = Math.abs(k); !b && s-- > 0;) b = cut((k < 0 ? -s : s) / 500);
        return (memo[k] = b || [[0.006, 0], [0, 0.006], [-0.006, 0], [0, -0.006]]);
      };
    }
    var XD = new T.Vector3(1, 0, 0), XN = new T.Vector3(0, 0, 1);
    // (slow: a closed fist's place is sought one step a call; null until it is found)
    function gripOn(H, list, basis, o, slow) {
      var id = list.map(function (e) { return e[0].uuid + e[1].elements.map(function (x) { return x.toFixed(4); }).join(); }).join('|') + (basis ? basis.map(function (v) { return v.toArray().map(function (x) { return x.toFixed(3); }).join(); }).join('|') : '');
      var ym = (H.M.rest[1].y + H.M.rest[4].y) / 2;
      var mm = H.M.memo || (H.M.memo = {}), pd = H.M.pend || (H.M.pend = {}), cut = pd[id] || !mm[id] && cutter(list, basis ? basis[0] : XD, basis ? basis[1] : XN, ym);
      if (slow && o && o.fist && !mm[id]) { if (!pd[id]) { pd[id] = cut; cut.f = window.AFKHands.fister(H.M, cut, o); return null; } if (!cut.f()) return null; o = Object.assign({ fister: cut.f }, o); delete pd[id]; }
      return handPose(H, keep(H, id, function () { return window.AFKHands.grip(H.M, cut, o); }));
    }
    // a turn held to `max` radians
    function most(q, max) { var a = 2 * Math.acos(Math.min(1, Math.abs(q.w))); if (a > max) q.copy(new T.Quaternion().slerp(q, max / a)); return q; }
    // a weapon or blade in this hand: the hand (its bone, not DC3D's joint) turned so the handle runs through the fist as it should, the piece
    // moved against the palm, the fingers closed on its own handle at `y` along the weapon's frame
    function holdRod(H, c, m, node, y) {
      var nq = node.getWorldQuaternion(new T.Quaternion()).premultiply(H.joint.getWorldQuaternion(Q1).invert()), Y = new T.Vector3(0, 1, 0).applyQuaternion(nq), up = Y.dot(H.a) < 0 ? -1 : 1;
      var R = most(new T.Quaternion().setFromUnitVectors(H.a, Y.multiplyScalar(up)), 1.3), inv = nq.clone().invert(), f = c.unit(node) / c.kb;
      var flip = new T.Matrix4().makeRotationX(up < 0 ? Math.PI : 0), M = flip.clone().multiply(new T.Matrix4().makeScale(f, f, f)).multiply(new T.Matrix4().makeTranslation(0, -y, 0)).multiply(new T.Matrix4().compose(m.position, m.quaternion, m.scale));
      var B2 = [H.d, H.n].map(function (v) { return v.clone().applyQuaternion(R).applyQuaternion(inv).transformDirection(flip); });
      var g = gripOn(H, [[m.geometry, M]], B2);
      g.c.applyQuaternion(R); node.worldToLocal(H.joint.localToWorld(V1.copy(g.c)));
      m.position.x += V1.x; m.position.z += V1.z; H.joint.worldToLocal(node.localToWorld(g.c.set(V1.x, y, V1.z)));
      g.align = R; g.drops = !H.i; H.hold = g;
    }
    // each frame: every hand toward what it holds (or at ease), its bone turned with it, the forearm sharing the hand's turn about itself
    var HT = new T.Quaternion(), HV = new T.Vector3(), HW = new T.Vector3();
    function poseHands(B, st, dt) {
      if (!B.hands[0] && !B.hands[1]) return;
      var down = DOWN[st], k = dt == null || !B.handsOn ? 1 : 1 - Math.exp(-Math.min(0.1, dt) / 0.07);
      if (dt === 0 && B.handsOn) k = 0; B.handsOn = true;
      B.hands.forEach(function (H, i) {
        if (!H) return;
        var W = H.work || H.hold; if (down && W && (W.drops || i && B.haft)) W = null;
        // (a bow's string: the drawing fingers hooked on it while it is drawn, the hand's bone moved so the string lies in them)
        var dk = !i && B.bow && !down && B.hookK == null ? Math.min(1, (B.bow.bw.piv.userData.drawK || 0) / 0.25) : 0; if (dk > 0) { if (B.bow.bw.piv.userData.loosed) dk = 0; else W = H.hook || (H.hook = gripRod(H, 0.005)); }
        H.bone.position.set(0, 0, 0); if (!i && B.hookK != null && !down) { dk = B.hookK; var hk = H.hook || (H.hook = gripRod(H, 0.005)); W = dk > 0.5 ? hk : null; H.bone.position.set(-hk.c.x, -0.04 - hk.c.y, -hk.c.z).multiplyScalar(dk); } else if (dk > 0) H.bone.position.set(-W.c.x, -0.04 - W.c.y, -W.c.z).multiplyScalar(dk);
        var q = W ? W.q : st === 'work' && H.laid || H.ease; H.want = W;
        for (var j = 0; j < 15; j++) H.fb[j].quaternion.slerp(q[j], k);
        if (i && B.bow && W && !H.work) {
          // (DC3D keeps the bow upright whatever the arm does: the hand turned on its wrist to it)
          var arc = B.bow.bw.arc; arc.updateWorldMatrix(true, false); arc.getWorldQuaternion(HT).premultiply(H.joint.getWorldQuaternion(Q1).invert()); HV.set(0, 1, 0).applyQuaternion(HT);
          H.bone.quaternion.copy(most(HT.setFromUnitVectors(H.a, HV), 1.1)); HV.copy(W.c).applyQuaternion(H.bone.quaternion);
          H.joint.worldToLocal(arc.getWorldPosition(HW)); B.bow.bw.piv.position.add(HV.sub(HW));
        } else if (W && W.align) H.bone.quaternion.slerp(W.align, k); else H.bone.quaternion.slerp(HT.set(0, 0, 0, 1), k);
        HT.copy(H.joint.quaternion).multiply(H.bone.quaternion); var tw = 2 * Math.atan2(HT.y, HT.w); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
        H.elb.rotation.set(0, down ? 0 : Math.max(-0.8, Math.min(0.8, tw * 0.5)), 0);
      });
    }
    // what work3d.js uses: a tool in a hand (tool: its grip, worked out once a key), the arm put so the fist closes on the handle at a world point
    // with the handle along a world direction, the empty hand
    function handApi(B) {
      if (!B.hands[0] && !B.hands[1]) return null;
      return {
        n: B.n,
        has: function (i) { return !!B.hands[i]; },
        tool: function (i, key, list, o, slow) { var H = B.hands[i]; if (!H) return null; if (!H.cache[key]) { var ln = o && o.lean || 0, W = gripOn(H, list.map(function (e) { return [e[0], new T.Matrix4().makeScale(1 / H.mu, 1 / H.mu, 1 / H.mu).multiply(e[1]).premultiply(M4.makeRotationZ(-ln))]; }), null, o, slow); if (!W) return null; H.cache[key] = W; if (ln) { W.la = H.a.clone().multiplyScalar(Math.cos(ln)).addScaledVector(H.d, Math.sin(ln)); W.mid = Math.max(-1.2, Math.min(1.2, -Math.atan2(H.a.x, H.a.z))); } } return (H.work = H.cache[key]); },   // (o.lean: a handle that lies slantwise in the fist, from the root of the forefinger to the heel of the hand, radians toward the fingers: la its line; mid: the forearm's roll with the thumb forward - a body made with its palms to the front starts far from it)
        rod: function (i, r, real) { var H = B.hands[i]; if (!H) return null; if (real) r /= H.M.k; var key = 'rod' + r; if (!H.cache[key]) H.cache[key] = gripRod(H, r); return (H.work = H.cache[key]); },
        free: function (i) { if (B.hands[i]) { B.hands[i].work = null; B.hands[i].laid = null; } },
        // (the empty hand down on a flat thing: its fingers and thumb on it, not at ease and hanging under the palm)
        lay: function (i) { var H = B.hands[i], L; if (!H) return; if (H.cache.lay === undefined) { L = keep(H, 'lay', function () { return window.AFKHands.lay(H.M); }); H.cache.lay = L ? handPose(H, L).q : null; } H.laid = H.cache.lay; },
        put: function (fo, A, i, at, dir, pole, thumb, fix, roll) { var H = B.hands[i], W = H.work || H.neutral; return putHand(fo, B, A, H, W.c, at, dir, pole, null, thumb, fix, roll); },
        roll: function (i) { var S = B.hands[i] && B.hands[i].sw; return S && S.rl; },   // (after a put with `fix` and a roll: [the roll the haft asks of the forearm, how far the haft stands off the forearm's line])   // (fix: the elbow as `pole` has it, not sought; a number: and that share of the turn at most)
        // (the way across the palm, toward the thumb, world)
        mid: function (i) { var H = B.hands[i]; return H && H.work && H.work.mid || 0; },
        line: function (i, out) { var H = B.hands[i]; return out.copy(H.work && H.work.la || H.a).applyQuaternion(H.joint.getWorldQuaternion(HT)); },
        // (the palm laid on something, facing `way`)
        flat: function (fo, A, i, at, way, pole) { var H = B.hands[i]; return putHand(fo, B, A, H, H.palm || (H.palm = H.o.clone().addScaledVector(H.n, H.M.frame.palm * H.mu)), at, way, pole, H.n); },
        done: function (dt) { poseHands(B, 'work', dt); }
      };
    }
    // the hand turned so the line across its palm (or `line`) runs along `dir` (thumb -1: the thumb to the butt), the fist's middle c
    // at `at`. The elbow is swung round from where `pole` has it to where the wrist bends least: sought wide when a hand takes hold, then
    // followed a little a frame
    function putHand(fo, B, A, H, c, at, dir, pole, line, thumb, fix, roll) {
      var wide = fix && fix.swing || 1.7; if (fix && fix.swing) fix = undefined;   // (fix.swing: the elbow sought as ever, but no further round from `pole` than that)
      var y = new T.Vector3(), L = limb(B, A), was = L.fist, la = line || !line && H.work && H.work.c === c && H.work.la || H.a, S = H.sw, H1 = B.e.dcH || 0.86, pw = new T.Vector3(), p0 = new T.Vector3().fromArray(pole);
      armFrame(fo, A); (SO.e0 = SO.e0 || new T.Quaternion()).copy(SO.Pq).multiply(A.sh.quaternion).multiply(A.el.quaternion);
      var ax = at.clone().sub(SO.S).normalize().applyQuaternion(SO.Fq.clone().invert());
      if (!S || S.of !== c) S = H.sw = { of: c, psi: 0, goal: 0, sg: thumb || 1, n: 0, fresh: true };
      L.fist = c; NB = !line && H.work && H.work.c === c && H.work.mid || 0;
      var sg = S.sg, full = 1, tq = new T.Quaternion(), turned = function (e, q) { if (!dir) return q.copy(e); aimHand(e, q, la, dir, sg, fix ? roll : undefined); return full === 1 ? q : q.copy(tq.copy(e).slerp(q, full)); };
      // (fix.pole, a share of the hand's turn: the elbow as `pole` has it. Two answers can fit, the elbow bent or the arm straight and the wrist folded: the one of the frame before, and never the straight one where a bent one is found)
      if (fix && fix.pole) {
        full = fix.pole; var from9 = function (e) { SO.e0.copy(e); solveArm(L, at, turned, pole, 16); return { e: SO.e.clone(), ph: SO.ph, err: SO.err }; }, ok9 = function (a) { return a && a.ph < -0.25 && a.err < 0.006 * H1; };
        var b9 = S.e9 && from9(SO.Pq.clone().multiply(S.e9)), k9;
        for (k9 = 0; k9 < 3 && !ok9(b9); k9++) { solveArm(L, SO.S.clone().lerp(at, 1 - 0.2 * k9), null, pole, 16); var c9 = from9(SO.e.clone()); if (!b9 || ok9(c9) || c9.err < b9.err - 0.002) b9 = c9; }
        SO.e0.copy(b9.e);
      }
      var go = function (psi, f) {   // (f: how much of the turn; 1 all of it)
        full = f == null ? 1 : f; var err = solveArm(L, at, turned, pw.copy(p0).applyAxisAngle(ax, psi).toArray(), 16);
        var off = dir ? Math.acos(Math.max(-1, Math.min(1, y.copy(la).applyQuaternion(SO.q).dot(dir) * sg))) : 0, q = HT.copy(SO.e).invert().multiply(SO.q), bend = 2 * Math.acos(Math.min(1, Math.hypot(q.y, q.w))), tw = 2 * Math.atan2(Math.abs(q.y), Math.abs(q.w));
        return { E: 25 * err / H1 + 2 * off * off + 0.5 * bend * bend + 0.08 * tw * tw + 0.05 * psi * psi, err: err, off: off, psi: psi };
      };
      var best = null, R, n, scan = function () { best = null; for (n = -6; n <= 6; n++) { if (Math.abs(n * 0.28) > wide) continue; R = go(n * 0.28); if (!best || R.E < best) { best = R.E; S.goal = n * 0.28; } } };
      if (fix) S.psi = S.goal = 0;
      else if (S.fresh) { scan(); S.psi = S.goal; S.fresh = false; }
      else if (Math.abs(S.goal - S.psi) > 0.05) S.psi += Math.max(-0.05, Math.min(0.05, S.goal - S.psi));
      else {
        R = go(S.psi); best = R.E; S.n++;
        var q1 = Math.max(-wide, Math.min(wide, S.psi + (S.n & 1 ? 0.04 : -0.04))), bad = R.off > 0.45 || R.err > 0.01 * H1; R = go(q1); if (R.E < best - 1e-4) { best = R.E; S.psi = q1; }
        S.goal = S.psi; if (bad && S.n % 16 === 0) { var b0 = best; scan(); if (best > b0 * 0.7) S.goal = S.psi; }   // (stuck: sought wide again now and then, and gone over to smoothly)
      }
      var cap = typeof fix === 'number' ? fix : fix && fix.pole || 1; R = go(S.psi, cap);   // (fix as a number: no more than that share of the hand's turn)
      // (a bent wrist falls short of the thing: only as far bent as still reaches it)
      var tol = 0.016 * H1, f0; if (R.err > tol) { f0 = 0; var f1 = cap; for (n = 0; n < 6; n++) { var fm = (f0 + f1) / 2; if (go(S.psi, fm).err > tol) f1 = fm; else f0 = fm; } R = go(S.psi, f0); if (R.err > tol * 1.2) { var R0 = go(0, 0); if (R0.err > R.err) R = go(S.psi, f0); else R = R0; } }
      if (fix && fix.pole) S.e9 = SO.Pq.clone().invert().multiply(SO.e);
      L.fist = was; H.off = R.off; H.f = f0 == null ? cap : f0; setArm(A); if (fix && roll != null) S.rl = [AT, AH];
      return R.err;
    }
    // the hand's turn that brings its own line `la` onto a world direction: the forearm rolled first, as far as it rolls, the wrist bent for the rest
    var AD = new T.Vector3(), AV = new T.Vector3(), AY = new T.Vector3(0, 1, 0);
    var AT = 0, AH = 0, NB = 0;
    function aimHand(e, q, la, dir, sg, rl) {   // (rl, the chop's own: the forearm's roll as given, from the stroke's table - NaN: as found, and noted in AT, AH)
      AD.copy(dir).multiplyScalar(sg || 1).applyQuaternion(W1.copy(e).invert());
      var t = Math.atan2(AD.x, AD.z) - Math.atan2(la.x, la.z); t = Math.atan2(Math.sin(t), Math.cos(t));
      if (NB) { t -= NB; t = Math.atan2(Math.sin(t), Math.cos(t)) + NB; }
      if (rl != null) { AT = t; AH = Math.hypot(AD.x, AD.z); t = rl === rl ? rl : NB + Math.max(-1.7, Math.min(1.7, t - NB)) * Math.min(1, AH / 0.35); }
      else t = NB + Math.max(-1.7, Math.min(1.7, t - NB)) * Math.min(1, Math.hypot(AD.x, AD.z) / 0.35);   // (nearly along the forearm: which way round says little)
      W2.setFromAxisAngle(AY, t); AV.copy(la).applyQuaternion(W2);
      return q.copy(e).multiply(most(W3.setFromUnitVectors(AV, AD), 1.15)).multiply(W2);
    }
    // no further than a wrist goes: turned about the forearm up to 1.7, bent up to 1.15
    var W1 = new T.Quaternion(), W2 = new T.Quaternion(), W3 = new T.Quaternion();
    function wristed(e, q) {
      var r = W1.copy(e).invert().multiply(q); if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w);
      var l = Math.hypot(r.y, r.w); if (l > 1e-6) W2.set(0, r.y / l, 0, r.w / l); else W2.set(0, 0, 0, 1);
      r.multiply(W3.copy(W2).invert()); return q.copy(e).multiply(most(r, 1.15)).multiply(most(W2, 1.7));
    }
    // an apron on this body: its front laid on the body's own front as bound (the bib flat on the chest, not standing off a leaning one), the
    // neck strap bent back over the shoulders and round the neck, and skinned to the body's bones: the bib goes with the chest, the skirt
    // with the hips and part way with the thighs. g0: the art's geometries
    // (sharing their points; metres, the origin the waist's front centre), mats: a material each; what comes back stands beside the body
    function wearApron(B, c, g0, mats) {
      var kept = c.g.userData.aprons || (c.g.userData.aprons = {}), G = new T.Group(); G.name = 'afkApron';   // (laid out once a body and apron)
      (kept[g0[0].uuid] || (kept[g0[0].uuid] = layApron(B, c, g0))).forEach(function (h, q) {
        var m = new T.SkinnedMesh(h, mats[q]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.afkOwn = true; m.bind(B.mesh.skeleton, B.mesh.bindMatrix); G.add(m);
      });
      return G;
    }
    function layApron(B, c, g0) {
      var r = c.r, fo = c.fo, J = c.J, H = B.e.dcH || 0.86, k = UPM * H / 0.86, pa = g0[0].attributes.position, n = pa.count, i, bb = new T.Box3().setFromBufferAttribute(pa);
      var body = B.mesh.geometry, bp = body.attributes.position, bi = body.attributes.skinIndex, bw = body.attributes.skinWeight, bones = B.mesh.skeleton.bones;
      var isArm = bones.map(function (b) { return /afkBody:(sh|el|hand)/.test(b.name); }), idx = function (nm) { return bones.findIndex(function (b) { return b.name === 'afkBody:' + nm; }); }, hips = idx('hips'), thR = idx('hip-1'), thL = idx('hip1');
      // the body's front (its furthest forward) on a grid, the arms left out, empty cells from their neighbours
      var CS = 0.012 * H, NX = 44, y0 = J.hips.y - 0.3 * H, NY = 50, Z = new Float32Array(NX * NY).fill(-1e9), cell = function (x, y) { return Math.max(0, Math.min(NY - 1, Math.floor((y - y0) / CS))) * NX + Math.max(0, Math.min(NX - 1, Math.floor(x / CS + NX / 2))); };
      var near = [];
      for (i = 0; i < bp.count; i++) { var a = 0; for (var j = 0; j < 4; j++) if (isArm[bi.getComponent(i, j)]) a += bw.getComponent(i, j); if (a > 0.35) continue; var x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), q = cell(x, y); if (z > Z[q]) Z[q] = z; if (y > J.hips.y && y < J.head.y) near.push(i); }
      for (var it = 0; it < 6; it++) { var Z2 = Z.slice(); for (i = 0; i < Z.length; i++) if (Z[i] < -1e8) { var s = 0, m = 0; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (e) { var cx = i % NX + e[0], cy = Math.floor(i / NX) + e[1]; if (cx < 0 || cy < 0 || cx >= NX || cy >= NY) return; var v = Z[cy * NX + cx]; if (v > -1e8) { s += v; m++; } }); if (m) Z2[i] = s / m - 0.004 * H; } Z = Z2; }
      var front = function (x, y) { var f = Z[cell(x, y)]; return f < -1e8 ? J.hips.z : f; };
      var smoothF = function (x, y) { var s = 0, m = 0; for (var a = -2; a <= 2; a++) for (var b = -2; b <= 2; b++) { s += front(x + a * CS, y + b * CS); m++; } return Math.max(s / m, front(x, y)); };
      // the waist, the bib's top edge (under the collar bones) and the strap
      var wy = J.hips.y + 0.085 * H, bib = bb.max.y > 0.15 ? 0.262 : 0, top = J.neck.y - 0.085 * H, sy = bib ? (top - wy) / bib : k, sx = k * 1.02, gap = 0.009 * H;
      var nk = J.neck, nr = 0.06 * H, P = new Float32Array(n * 3), apex = bb.max.y, bx = 0.105 * sx;
      // (the neck's own width, just over the collar)
      near.forEach(function (v) { if (Math.abs(bp.getY(v) - nk.y) < 0.012 * H && Math.abs(bp.getZ(v) - nk.z) < 0.03 * H) nr = Math.max(nr, Math.min(0.1 * H, Math.abs(bp.getX(v)) * 0.75)); });
      var backZ = 1e9; near.forEach(function (v) { if (Math.abs(bp.getX(v)) < 0.03 * H && Math.abs(bp.getY(v) - nk.y) < 0.025 * H) backZ = Math.min(backZ, bp.getZ(v)); }); if (backZ > 1e8) backZ = nk.z - 0.05 * H;
      var topY = function (x) { var m = -1e9; near.forEach(function (v) { if (Math.abs(Math.abs(bp.getX(v)) - x) < 0.012 * H && Math.abs(bp.getZ(v) - nk.z) < 0.03 * H && bp.getY(v) < nk.y + 0.03 * H) m = Math.max(m, bp.getY(v)); }); return m > 0 ? m : nk.y; }, sX = nr + 0.015 * H, shY = Math.max(nk.y - 0.022 * H, Math.min(nk.y + 0.004 * H, topY(sX)));
      var strap = bib ? function (u, sd, out) {   // the strap's middle: from the bib's corner up to the side of the neck, then round behind it
        var A = [bx, top, smoothF(bx, top) + gap], S = [sX, shY + gap, nk.z + 0.012 * H], C = [0, nk.y + 0.002 * H, backZ - gap];
        if (u < 0.6) { var t = u / 0.6, X = A[0] + (S[0] - A[0]) * t, Y = A[1] + (S[1] - A[1]) * t; out.set(X * sd, Y, Math.max(A[2] + (S[2] - A[2]) * t * t, t < 0.85 ? front(X * sd, Y) + gap * 0.7 : -1e9)); }
        else { var w = (u - 0.6) / 0.4, an = w * Math.PI / 2; out.set(S[0] * Math.cos(an) * sd, S[1] + (C[1] - S[1]) * w, S[2] + (C[2] - S[2]) * Math.sin(an)); }
        return out;
      } : null;
      var si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), v = new T.Vector3(), v2 = new T.Vector3();
      // (the art's loop: half an ellipse from the bib's corners to its top)
      var loopX = function (u) { return 0.115 * Math.cos(Math.min(1, u) * Math.PI / 2); }, loopY = function (u) { return bib + (apex - bib) * Math.sin(Math.min(1, u) * Math.PI / 2); };
      // (the art's own front face, evened out: each point keeps how far it lies behind or before that, so its two leathers and its pockets stay in order)
      var FN = 30, FM = 52, F0 = new Float32Array(FN * FM).fill(-1e9), fx = function (x) { return (x + 0.29) / 0.02; }, fy = function (y) { return (y + 0.5) / 0.02; };
      for (i = 0; i < n; i++) { var c0 = Math.round(fy(pa.getY(i))) * FN + Math.round(fx(pa.getX(i))); if (pa.getZ(i) > F0[c0]) F0[c0] = pa.getZ(i); }
      for (it = 0; it < 10; it++) { var F1 = F0.slice(); for (i = 0; i < F0.length; i++) { var fs = 0, fn = 0, cx0 = i % FN, cy0 = Math.floor(i / FN); for (var ey = -1; ey < 2; ey++) for (var ex = -1; ex < 2; ex++) { var qx = cx0 + ex, qy = cy0 + ey; if (qx < 0 || qy < 0 || qx >= FN || qy >= FM) continue; var fv = F0[qy * FN + qx]; if (fv > -1e8) { fs += fv; fn++; } } if (fn && (it > 7 || F0[i] < -1e8)) F1[i] = fs / fn; } F0 = F1; }
      var face = function (x, y) { var X = Math.max(0, Math.min(FN - 1.01, fx(x))), Y = Math.max(0, Math.min(FM - 1.01, fy(y))), a = Math.floor(X), b = Math.floor(Y), u = X - a, w = Y - b, g = function (p, q) { var v = F0[q * FN + p]; return v > -1e8 ? v : 0; }; return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - w) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * w; };
      // (the strap kept on the cloth: out along the nearest skin's normal, three points of it so one stray fold does not throw it off)
      var bn = body.attributes.normal, out3 = function (v) {
        for (var r = 0; r < 3; r++) {
          var L = []; for (var q = 0; q < near.length; q++) { var e = near[q], dx = bp.getX(e) - v.x, dy = bp.getY(e) - v.y, dz = bp.getZ(e) - v.z, d = dx * dx + dy * dy + dz * dz; if (L.length < 3 || d < L[2][0]) { L.push([d, e]); L.sort(function (a, b) { return a[0] - b[0]; }); L.length = Math.min(3, L.length); } }
          var push = 0, N = v2.set(0, 0, 0); L.forEach(function (o) { var e = o[1], nx = bn.getX(e), ny = bn.getY(e), nz = bn.getZ(e); push = Math.max(push, gap - ((v.x - bp.getX(e)) * nx + (v.y - bp.getY(e)) * ny + (v.z - bp.getZ(e)) * nz)); N.x += nx; N.y += ny; N.z += nz; });
          if (push <= 0) break; v.addScaledVector(N.normalize(), Math.min(push, 0.03 * H));
        }
        return v;
      };
      var SP = []; if (bib) for (i = 0; i <= 24; i++) SP.push([out3(strap(i / 24, 1, new T.Vector3())), out3(strap(i / 24, -1, new T.Vector3()))]);
      var strapAt = function (u, sd, out) { var x = Math.max(0, Math.min(23.999, u * 24)), a = Math.floor(x), k3 = sd > 0 ? 0 : 1; return out.lerpVectors(SP[a][k3], SP[a + 1][k3], x - a); };
      if (bib) for (it = 0; it < 2; it++) for (var k4 = 0; k4 < 2; k4++) { var cp = SP.map(function (q) { return q[k4].clone(); }); for (i = 1; i < 24; i++) SP[i][k4].copy(cp[i - 1]).add(cp[i + 1]).multiplyScalar(0.5).lerp(cp[i], 0.4); }
      for (i = 0; i < n; i++) {
        var ax = pa.getX(i), ay = pa.getY(i), az = pa.getZ(i), px, py, pz, on = 0, up = 0;
        if (bib && ay > bib + 0.004) {
          var u = Math.atan2((ay - bib) / (apex - bib), Math.abs(ax) / 0.115) / (Math.PI / 2), sd = ax < 0 ? -1 : 1; strapAt(u, sd, v);
          var ox = (ax - loopX(u) * sd) * k * 0.6, oy = (ay - loopY(u)) * k * 0.6; px = v.x + ox; py = v.y + oy; pz = v.z + (u < 0.6 ? 0 : -Math.abs(ox + oy) * 0.3); up = 1;
        } else {
          px = ax * sx; py = wy + ay * (ay > 0 ? sy : k); var f = smoothF(px, py) + gap, own = front(0, wy) + face(ax, ay) * k;
          if (bib) { pz = ay > 0 ? f + 0.004 * H : Math.max(f, f + (own - f) * Math.min(1, -ay / 0.3) * 0.5); if (Math.abs(px) > 0.17 * H) pz -= (Math.abs(px) - 0.17 * H) * 1.2; }
          else { pz = az * k + (front(0, wy) + gap - bb.max.z * k * 0.72); if (pz > J.hips.z) pz = Math.max(pz, f); }
          on = smoothstep((ay + 0.02) / 0.1);
        }
        if (bib && !up) pz += Math.max(-0.03, Math.min(0.02, az - face(ax, ay))) * k;
        P[i * 3] = px; P[i * 3 + 1] = py; P[i * 3 + 2] = pz;
        // the bones: the body's nearest skin over the waist, the hips and the thighs under it
        var W = {}, add = function (b, w) { if (w > 0.003) W[b] = (W[b] || 0) + w; };
        if (on > 0 || up) { var bd = 1e9, bv = 0; for (j = 0; j < near.length; j += 3) { var e = near[j], dx = bp.getX(e) - px, dy = bp.getY(e) - py, dz = bp.getZ(e) - pz, dd = dx * dx + dy * dy + dz * dz; if (dd < bd) { bd = dd; bv = e; } } for (j = 0; j < 4; j++) { var b1 = bi.getComponent(bv, j), w1 = bw.getComponent(bv, j); if (up && isArm[b1]) b1 = idx('torsoIn'); add(b1, w1 * (up ? 1 : on)); } }
        if (!up && on < 1) { var low = smoothstep((-ay - 0.08) / 0.3) * 0.55, lr = smoothstep(px / (0.16 * H) + 0.5); add(hips, (1 - on) * (1 - low)); add(thR, (1 - on) * low * (1 - lr)); add(thL, (1 - on) * low * lr); }
        var es = Object.keys(W).map(function (b) { return [+b, W[b]]; }).sort(function (p, q) { return q[1] - p[1]; }).slice(0, 4), tot = es.reduce(function (s, e) { return s + e[1]; }, 0) || 1;
        for (j = 0; j < es.length; j++) { si[i * 4 + j] = es[j][0]; sw[i * 4 + j] = es[j][1] / tot; }
      }
      var pos = new T.BufferAttribute(P, 3), SI = new T.BufferAttribute(si, 4), SW = new T.BufferAttribute(sw, 4);
      return g0.map(function (g) {
        var h = new T.BufferGeometry(); h.setAttribute('position', pos); h.setAttribute('color', g.attributes.color); h.setAttribute('skinIndex', SI); h.setAttribute('skinWeight', SW); h.setIndex(g.index); h.computeVertexNormals();
        // (the art's smooth normals kept but on the strap, which is bent)
        var hn = h.attributes.normal, gn = g.attributes.normal; for (var w3 = 0; w3 < n; w3++) if (!bib || pa.getY(w3) <= bib + 0.004) hn.setXYZ(w3, gn.getX(w3), gn.getY(w3), gn.getZ(w3));
        h.userData.keep = true; return h;
      });
    }
    function smoothstep(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
    // the helm on the head: centred on the head's own points (those the head bone carries) at the bind, its width over the head's,
    // its top a little over the crown; the head bone shrunk a little inside it (no ear or nose through the steel)
    // the body's head in the head joint's frame at the bind: the box of the points the head bone carries (null when none)
    // (d.free: 1 a point that a helm or hat neither measures nor tucks in - the Tiefling's tall horns, which come out through it; 2: tucked in, not measured - the Dwarf's long hair behind)
    function freeOf(d) { if (!d.free) return null; if (!d.freeA) { var t = atob(d.free); d.freeA = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) d.freeA[i] = t.charCodeAt(i); } return d.freeA; }
    function headBox(d, mesh, r) {
      var hi = d.hosts.indexOf('head'); if (hi < 0) return null;
      var g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pa = g.attributes.position, bb = new T.Box3(), fr = freeOf(d);
      for (var i = 0; i < pa.count; i++) {
        if (fr && fr[i]) continue;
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
      var F = fitOf(c.set, 'helm', c.real), on = F.on && perBody(F.on, c.key); if (on) for (var kk in on) F[kk] = on[kk];
      var hw = (bb.max.x - bb.min.x) * mpu * (perBody(HEADW, c.key, 'headw') || [1])[0], pb = P.box, aw = pb[3] - pb[0], ah = pb[4] - pb[1];
      var s = F.w * hw / aw;
      // (tipped about its own middle; its height and depth by their own factors)
      var W = perBody(HEADW, c.key, 'headw') || [1, 0], cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2 - W[1] / mpu, top = bb.max.y * mpu + F.top - (W[5] || 0);
      var sy = s * (F.sy || 1), sz = s * (F.sz || 1);
      if (F.seat) {   // (a piece worn on the skull itself, a cap or a circlet: its rim round the head as wide and deep as that is where the rim lies - no ears, horns or hair knot counted)
        var S = F.seat, yR = bb.max.y * mpu - (W[5] || 0) - (F.at || S.at), q = [], zl = 1e9, zh = -1e9; B.headSkin.w.forEach(function (e) { if (e[1] < 0.6 || e[2]) return; V1.fromBufferAttribute(B.headSkin.g.attributes.position, e[0]).applyMatrix4(B.headSkin.toHead).multiplyScalar(mpu); if (Math.abs(V1.y - yR) > 0.015) return; q.push([V1.x, V1.z]); if (V1.z < zl) zl = V1.z; if (V1.z > zh) zh = V1.z; });
        if (W[1] > 0) { if (F.back) zh = Math.min(zh, zl + F.back); else zl = Math.max(zl, zh - 0.24); }   // (a snout's brow reaches far before the skull: from the brow back, or `back` from behind)
        var zm = (zl + zh) / 2, xs = q.filter(function (p) { return Math.abs(p[1] - zm) < (zh - zl) * 0.42; }).map(function (p) { return p[0]; }).sort(function (a, b) { return a - b; }), n9 = Math.floor(xs.length * 0.03);
        if (xs.length > 20) {
          var x0 = xs[n9], x1 = xs[xs.length - 1 - n9], half = Math.min((x1 - x0) / 2, (zh - zl) * 0.46); cx = (x0 + x1) / 2 / mpu;
          s = (half + S.room) / S.rim[0]; sz = ((zh - zl) / 2 + S.room) / ((S.rim[1] - S.rim[2]) / 2); sy = (s + sz) / 2 * (F.sy || 1);
          top = yR + (pb[4] - S.rim[3]) * sy; cz = zm / mpu + ((pb[2] + pb[5]) / 2 - (S.rim[1] + S.rim[2]) / 2) * sz / mpu;
        }
      }
      P.m.scale.set(s / mpu, sy / mpu, sz / mpu); P.m.rotation.x = F.tip || 0;
      V1.set((pb[0] + pb[3]) / 2 * s, (pb[1] + pb[4]) / 2 * sy, (pb[2] + pb[5]) / 2 * sz).applyEuler(P.m.rotation);
      P.m.position.set(cx - V1.x / mpu, (top - ah * sy / 2 - V1.y) / mpu, cz + ((F.dz || 0) - V1.z) / mpu);
      r.head.add(P.m);
      if (F.drape != null) drape(B, P.m, r.head, F.drape, { x: cx, z: cz, unit: 1 / mpu });
      hb.scale.setScalar(F.shrink); B.headBone = hb;
      var tl = W[6];
      tuckHead(B, P.m, { tail: tl ? [bb.max.y - tl[0] / mpu, bb.min.z + tl[1] / mpu] : null, closed: !!F.closed, snout: F.snout, keep: F.keep != null ? F.keep * c.k : null, hem: F.hem ? F.hem / mpu : 0, lip: F.lip, gap: (F.gap || (F.closed ? 0.012 : 0.006)) * c.k });
      B.shown.helm = name;
    }
    // the cloth behind a circlet (the art's points under `y0`) laid on the back of this very head: every point keeps its distance off the cloth's own
    // inner side, and that falls from the ring as cloth does - straight down, a little in, out again over hair and collar. (a: the head's middle, head units)
    function drape(B, m, head, y0, a) {
      var g = m.geometry.clone(), pa = g.attributes.position, M = m.matrix, Mi, pb = B.headSkin.g.attributes.position, NA = 48, NH = 40, u = a.unit, dh = 0.008 * u, i, j, k, R = new Float32Array(NA * NH), S0 = new Float32Array(NA).fill(1e9), th = [];
      m.updateMatrix(); Mi = new T.Matrix4().copy(M).invert(); var yr = V1.set(0, y0, 0).applyMatrix4(M).y, az = function (x, z) { return Math.atan2(x - a.x, z - a.z); }, col = function (t) { return ((t / Math.PI + 1) / 2 * NA + NA) % NA; };
      for (i = 0; i < pb.count; i++) { V1.fromBufferAttribute(pb, i).applyMatrix4(B.headSkin.toHead); j = Math.floor((yr - V1.y) / dh); if (j < -1 || j >= NH) continue; var rr = Math.hypot(V1.x - a.x, V1.z - a.z); if (rr > 0.2 * u) continue; var c0 = Math.floor(col(az(V1.x, V1.z))); for (k = -1; k <= 1; k++) for (var q = -1; q <= 1; q++) { var jj = j + q; if (jj < 0 || jj >= NH) continue; var id = jj * NA + (c0 + k + NA) % NA; if (rr > R[id]) R[id] = rr; } }
      // (the ring's inner side by direction, from the art just over the cloth)
      for (i = 0; i < pa.count; i++) { if (pa.getY(i) < y0 || pa.getY(i) > y0 + 0.012) continue; V1.fromBufferAttribute(pa, i).applyMatrix4(M); k = Math.floor(col(az(V1.x, V1.z))); S0[k] = Math.min(S0[k], Math.hypot(V1.x - a.x, V1.z - a.z)); }
      for (var n = 0; n < NA; n++) for (k = 0; k < NA; k++) if (S0[k] > 1e8) { var l = S0[(k + 1) % NA], p = S0[(k + NA - 1) % NA]; if (l < 1e8 || p < 1e8) S0[k] = Math.min(l, p); }
      for (k = 0; k < NA; k++) { var last = S0[k]; for (j = 0; j < NH; j++) { last = Math.min(last + dh * 0.5, Math.max(R[j * NA + k] + 0.004 * u, last - dh * 0.45)); R[j * NA + k] = last; } }
      for (n = 0; n < 3; n++) { var R2 = R.slice(); for (j = 0; j < NH; j++) for (k = 0; k < NA; k++) R[j * NA + k] = Math.max(R2[j * NA + k] - 0.003 * u, (R2[j * NA + k] * 2 + R2[j * NA + (k + 1) % NA] + R2[j * NA + (k + NA - 1) % NA] + (j ? R2[(j - 1) * NA + k] : R2[k]) + R2[Math.min(NH - 1, j + 1) * NA + k]) / 6); }
      for (i = 0; i < pa.count; i++) {
        if (pa.getY(i) >= y0) continue; V1.fromBufferAttribute(pa, i).applyMatrix4(M); var t = az(V1.x, V1.z), r0 = Math.hypot(V1.x - a.x, V1.z - a.z), d = (yr - V1.y) / dh, c1 = col(t), k0 = Math.floor(c1 - 0.5), fk = c1 - 0.5 - k0, j0 = Math.min(NH - 2, Math.floor(d)), fj = Math.min(1, d - j0); k0 = (k0 + NA) % NA;
        var at = function (jq) { return R[jq * NA + k0] * (1 - fk) + R[jq * NA + (k0 + 1) % NA] * fk; }, s0 = S0[k0] * (1 - fk) + S0[(k0 + 1) % NA] * fk, r1 = at(j0) * (1 - fj) + at(j0 + 1) * fj, w = Math.min(1, d / 2), r2 = r0 * (1 - w) + (r1 + Math.max(0, r0 - s0)) * w;
        V1.x = a.x + Math.sin(t) * r2; V1.z = a.z + Math.cos(t) * r2; V1.applyMatrix4(Mi); pa.setXYZ(i, V1.x, V1.y, V1.z);
      }
      g.computeBoundingBox(); g.computeBoundingSphere(); m.geometry = g; m.userData.afkOwnGeo = true;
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
      var hem = null; if (o.hem) { hem = []; for (i = 0; i < pts.length; i += 3) { var h1 = Math.floor((Math.atan2(pts[i] - cx, pts[i + 2] - cz) / Math.PI + 1) / 2 * NP) % NP, h2 = Math.hypot(pts[i] - cx, pts[i + 2] - cz) - o.gap; if (!hem[h1] || pts[i + 1] < hem[h1][0]) hem[h1] = [pts[i + 1], h2]; } }
      var g = m.geometry, P0 = hs.g.attributes.position, P = new Float32Array(P0.array), sk = hs.shrink(), H0 = hs.toHead, Hi = new T.Matrix4().copy(H0).invert(), n1 = 0;
      hs.w.forEach(function (e) {
        // (where the point stands with the head bone drawn small: its other bones, the neck's, are not)
        var sf = e[1] * sk + 1 - e[1], mv = Math.min(1, e[1] / 0.35);
        V1.fromBufferAttribute(P0, e[0]).applyMatrix4(H0);
        if (o.tail && V1.y < o.tail[0] && V1.z < o.tail[1]) { V1.z = o.tail[1] + (o.tail[1] - V1.z) * 0.12; V1.x *= 0.9; }
        V1.multiplyScalar(sf);
        // (o.hem: a thick mane that lies on the back (free 2) comes out behind under a hood's or a coif's hem: below it stays where it is, and the slope from the hem out to it is
        // made of the hair over the hem, slid down - drawn straight from inside the hem to outside it lay in flat strips)
        var slid = false;
        if (hem && e[2] && V1.z < cz) {
          var hx = V1.x - cx, hz = V1.z - cz, hr = Math.hypot(hx, hz), hp = hem[Math.floor((Math.atan2(hx, hz) / Math.PI + 1) / 2 * NP) % NP], dn = o.hem * 0.25, up = o.hem * 0.9;
          if (hp && hr > hp[1]) {
            if (V1.y <= hp[0] - dn) return;
            if (V1.y < hp[0] + up) { var ht = (V1.y - hp[0] + dn) / (dn + up), hf = (hr + (hp[1] * (o.lip ? 1 - (1 - o.lip) * Math.max(0, Math.min(1, (-hz / hr - 0.6) * 4)) : 1) - hr) * ht) / hr; V1.set(cx + hx * hf, hp[0] - dn + 2 * dn * ht, cz + hz * hf); slid = true; }
          }
        }
        // (o.side: spines out at the sides of a skull pressed in, that far of the piece's half width: their way out led through the hood's open front, where nothing holds a point)
        if (o.side) { var sx9 = (bb.max.x - bb.min.x) / 2 * o.side, ax9 = Math.abs(V1.x - cx); if (ax9 > sx9 && V1.z < bb.max.z) V1.x = cx + (V1.x > cx ? 1 : -1) * (sx9 + (ax9 - sx9) * 0.12); }
        if (e[2] && !hem && V1.y < bb.min.y + (bb.max.y - bb.min.y) * (o.closed ? 0.3 : 0.12)) return;   // (long hair (free 2) under the piece's rim falls as it is, out from under it)
        var x = V1.x - cx, y = V1.y - cy, z = V1.z - cz, r = Math.hypot(x, y, z), was = V2.copy(V1);
        if (r < 1e-6) return;
        var lim = map[bin(x, y, z, r)];
        if (slid) lim = 1e9;
        if (lim < 1e8 && o.keep != null && r > lim + o.keep) return;   // (horns, ears and a knot of hair outside a circlet stay out)
        if (lim < 1e8 && r > lim - o.gap) { var f = Math.max(0.2 * r, lim - o.gap) / r; V1.set(cx + x * f, cy + y * f, cz + z * f); }
        else if (o.snout != null && V1.z > bb.max.z) V1.z = bb.max.z + (V1.z - bb.max.z) * o.snout;
        if (V1.equals(was) && !o.tail && !slid) return;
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
        var hd = B.hands[kind === 'offhand' ? 1 : 0], fist = hd ? node.worldToLocal(hd.joint.localToWorld(V1.copy(hd.neutral.c))) : node.worldToLocal(c.fo.localToWorld(V1.copy(kind === 'offhand' ? c.J.handL : c.J.handR)));
        P.m.position.set(0, Math.max(-0.2 / mpu, Math.min(0.1 / mpu, fist.y)) - (Fw.foot && len < Fw.len ? (Fw.foot + Fw.grip) - Fw.foot * len / Fw.len : Fw.grip * len / Fw.len) / mpu, 0);   // (foot: how far the art goes on below its origin - a staff cut to `max` still stands with its foot by the ground)
        node.add(P.m); if (hd) holdRod(hd, c, P.m, node, fist.y); else { P.m.position.x = fist.x; P.m.position.z = fist.z; }   // (a hand hands3d could not read: the handle through the middle of its fist)
        if (kind === 'offhand') B.flat = { m: P.m, y: fist.y, p: null, q: null, pts: null };
        if (kind === 'weapon' && Fw.ember) B.ember = { m: P.m, at: Fw.ember };
        if (kind === 'weapon' && Fw.two) B.haft = { node: node, m: P.m, butt: P.m.position.y + pb[1] * s / mpu, head: P.m.position.y + pb[4] * s / mpu, x: P.m.position.x, z: P.m.position.z, y: P.m.position.y + (Fw.grip * s - (typeof Fw.two === 'number' ? Fw.two : 0.16)) / mpu, fist: P.m.position.y + Fw.grip * s / mpu };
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
    // an off-hand blade stays in the fist in the death fall (DC3D lets only the weapon go): where it would dip into the floor it is turned up
    // about the fist until it lies on it, and what is left (a fist lower than its own pommel) lifted
    var FA = new T.Vector3(), FB = new T.Vector3(), FC = new T.Vector3(), FQ = new T.Quaternion(), FP = new T.Quaternion();
    function layFlat(B, floorY, down) {
      var L = B.flat, m = L && L.m; if (!m || !down && !L.on) return;
      if (!L.p) { L.p = m.position.clone(); L.q = m.quaternion.clone(); }
      m.position.copy(L.p); m.quaternion.copy(L.q); L.on = false; if (!down) return;
      if (!L.pts) { var pa = m.geometry.attributes.position, S = {}; for (var i = 0; i < 80; i++) { var y = 1 - 2 * (i + 0.5) / 80, w = Math.sqrt(1 - y * y), an = i * 2.39996, b = -1e9, bi = 0; for (var j = 0; j < pa.count; j++) { var d = pa.getX(j) * w * Math.cos(an) + pa.getY(j) * y * 0.2 + pa.getZ(j) * w * Math.sin(an) + (i % 3 ? 0 : (i % 2 ? 1 : -1) * pa.getY(j)); if (d > b) { b = d; bi = j; } } S[bi] = 1; } L.pts = Object.keys(S).map(function (q) { return new T.Vector3().fromBufferAttribute(pa, +q); }); }
      var node = m.parent, low = function () { m.updateWorldMatrix(true, false); var lo = 1e9; L.pts.forEach(function (p) { FA.copy(p).applyMatrix4(m.matrixWorld); if (FA.y < lo) { lo = FA.y; FB.copy(FA); } }); return lo; };
      for (var it = 0; it < 6; it++) {
        var lo = low(), dy = floorY + 0.002 - lo; if (dy <= 0) return; L.on = true;
        node.localToWorld(FC.set(m.position.x, L.y, m.position.z)); FB.sub(FC); var len = FB.length(), ho = Math.hypot(FB.x, FB.z);
        if (it < 5 && ho > 0.02) {
          var a = Math.asin(Math.min(0.9, dy / Math.max(1e-4, ho))) * 1.02; FA.set(-FB.z, 0, FB.x).normalize();   // (the turn that takes the low end straight up)
          node.getWorldQuaternion(FP); FQ.setFromAxisAngle(FA.applyQuaternion(FP.invert()), a);
          FC.set(m.position.x, L.y, m.position.z); m.position.sub(FC).applyQuaternion(FQ).add(FC); m.quaternion.premultiply(FQ);
        } else { FC.copy(m.position); node.localToWorld(FC); FC.y += dy; m.position.copy(node.worldToLocal(FC)); }
      }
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
      var nk = F.nock || 1, e1 = h * (1 - nk) / 2, tt = acc(y1 - e1 - 0.02 * h, y1 - e1 + 1e-6), tb = acc(y0 + e1 - 1e-6, y0 + e1 + 0.02 * h), ym = (y0 + y1) / 2, gm = acc(ym - 0.03 * h, ym + 0.03 * h);
      var bx = gm[0] - (tt[0] + tb[0]) / 2, bz = gm[1] - (tt[1] + tb[1]) / 2, bl = Math.hypot(bx, bz), co = bl > 1e-4 ? bx / bl : 1, si = bl > 1e-4 ? bz / bl : 0;
      // into arc units: turned so the belly bulges toward +X, the grip on the origin, nock to nock F.len metres
      var u = c.unit(arc), s = F.len * c.k / u / h;
      for (i = 0; i < n; i++) {
        var x = pa.getX(i) - gm[0], z = pa.getZ(i) - gm[1];
        P[i * 3] = (x * co + z * si) * s; P[i * 3 + 1] = (pa.getY(i) - ym) * s; P[i * 3 + 2] = (-x * si + z * co) * s;
      }
      var tx = 0, tz = 0; [tt, tb].forEach(function (t) { var x = t[0] - gm[0], z = t[1] - gm[1]; tx += (x * co + z * si) * s / 2; tz += (-x * si + z * co) * s / 2; });
      // (a recurve's string lies along the back edge of its limbs at the nock, not down their middle)
      if (nk < 1) { var back = function (lo, hi) { var m = 1e9; for (var j = 0; j < n; j++) if (P[j * 3 + 1] >= lo && P[j * 3 + 1] <= hi) m = Math.min(m, P[j * 3]); return m; }, hn = h * s / 2 * nk, w0 = 0.02 * h * s; tx = (back(hn - w0, hn + w0) + back(-hn - w0, -hn + w0)) / 2; }
      var hy = h * s / 2, L = 2 * hy;
      geom.setAttribute('position', new T.BufferAttribute(P.slice(), 3));
      var m = new T.Mesh(geom, material('gear_' + name, d, tier, { noTint: true, unit: 1 / s }));
      geom.setAttribute('aFin', new T.BufferAttribute(P, 3));   // (the finish's grain stays on the wood as the limbs bend)
      m.name = 'afkGear:' + name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.afkOwn = true;
      arc.add(m); B.gear.push(m); B.mats.push(m.material);
      // DC3D's limbs out of sight (its string halves, resting string and arrow are groups of their own and stay)
      arc.children.forEach(function (ch) { if (ch.isMesh && ch !== m) { ch.layers.set(HIDE_LAYER); ch.userData.afkHid = true; } });
      var str = arc.getObjectByName('bowStr');
      var bw = { piv: piv, arc: arc, str: str, top: arc.getObjectByName('bowTop'), bot: arc.getObjectByName('bowBot'), arrow: arc.getObjectByName('bowArrow'), R: R, A: A,
        rest: new T.Vector3(), tipT: new T.Vector3(), tipB: new T.Vector3() };
      r._bw = bw;
      B.bow = { m: m, P: P, pos: geom.attributes.position, hy: hy, L: L, tx: tx, tz: tz, brace: F.brace, flex: F.flex, draw: F.draw, nock: nk, bw: bw, str: str, sx0: R * Math.cos(A) - R, slen: 2 * R * Math.sin(A), k: -1 };
      // (the bow hand's fingers round its grip: up the bow the thumb, the palm behind)
      var Hb = B.hands[1]; if (Hb) { var kg = u / c.kb, sgn = Hb.M.sg; Hb.hold = gripOn(Hb, [[geom, scaled(kg, 0)]], [new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -sgn)]); Hb.hold.drops = true; B.bow.at = piv.position.clone(); }
      bowFlex(B, 0); geom.computeBoundingBox(); geom.computeBoundingSphere();   // (in the arc's units: DC3D's drop reads the box)
      B.shown.bow = name;
      // (`string`: the string's own colour, half as thick as DC3D's white one: a copy in each of its three parts, theirs out of sight)
      if (F.string) { var sm = new T.MeshStandardMaterial({ color: F.string, roughness: 0.8 }); B.mats.push(sm); [str, bw.top, bw.bot].forEach(function (q) { if (!q) return; q.children.slice().forEach(function (ch) { if (!ch.isMesh || ch.userData.afkOwn) return; var c2 = new T.Mesh(ch.geometry, sm); c2.position.copy(ch.position); c2.quaternion.copy(ch.quaternion); c2.scale.set(ch.scale.x * 0.5, ch.scale.y, ch.scale.z * 0.5); c2.userData.afkOwn = true; c2.name = 'afkString'; ch.layers.set(HIDE_LAYER); ch.userData.afkHid = true; q.add(c2); B.gear.push(c2); }); }); }
      if (c.set.arrow && bw.arrow) nockArrow(B, c, c.set.arrow, tier);
      return true;
    }
    // the stave bent by its brace (a parabola: the tips back by brace x length) and more as the string is drawn (drawK 0..1)
    function bowFlex(B, k) {
      var W = B.bow; if (!W || Math.abs(k - W.k) < 0.01) return;
      W.k = k;
      var dep = W.L * (W.brace + (W.draw != null ? W.draw : W.brace * W.flex) * k), P = W.P, a = W.pos.array, hy = W.hy, hn = hy * W.nock;
      for (var i = 0; i < a.length; i += 3) { var t = P[i + 1] / hy; a[i] = P[i] - dep * t * t; a[i + 1] = P[i + 1]; a[i + 2] = P[i + 2]; }
      W.pos.needsUpdate = true;
      var xs = W.tx - dep * W.nock * W.nock;
      W.bw.tipT.set(xs, hn, W.tz); W.bw.tipB.set(xs, -hn, W.tz); W.bw.rest.set(xs, 0, W.tz);
      if (W.str) { W.str.position.set(xs - W.sx0, 0, W.tz); W.str.scale.set(1, W.L * W.nock / W.slen, 1); }
    }
    // the arrow on the string: the set's own art in DC3D's arrow group (`bowArrow`: its nock at the origin, its head along +X) in place of its
    // plain one. DC3D draws its arrow out with the string; ours keeps its length (its matrix undoes the group's stretch)
    function nockArrow(B, c, name, tier) {
      var P = piece(B, name, tier, { noTint: true }), ar = B.bow.bw.arrow; if (!P) return;
      var L = fitOf(c.set, 'bow').arrow || 0.8, pb = P.box, k = L * c.k / c.unit(B.bow.bw.arc) / (pb[4] - pb[1]);   // (the art stands on its nock, +Y to the head)
      ar.children.forEach(function (ch) { if (ch.isMesh) { ch.layers.set(HIDE_LAYER); ch.userData.afkHid = true; } });
      var G = new T.Group(); G.name = 'afkArrow'; P.m.rotation.set(0, 0, -Math.PI / 2); P.m.scale.setScalar(k); P.m.position.set(-pb[1] * k, 0, 0); P.m.userData.arw = true; G.add(P.m); ar.add(G); B.gear.push(G); B.bow.arrow = G; B.shown.arrow = name;
      // (DC3D stretches its arrow with the string: undone as the matrix is made, so never a frame late)
      G.updateMatrix = function () { var s = ar.scale; this.scale.set(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1)); T.Object3D.prototype.updateMatrix.call(this); };
    }
    // a material of its own with the same look (three's clone drops the shader's hook, and would write the finish's pictures out as text)
    function twin(m) { var u = m.userData, c; m.userData = {}; c = m.clone(); m.userData = u; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }
    // the set's arrow for the one that flies (scene3d): a mesh of its own, its middle at the origin, -Z ahead as DC3D's, in figure units; null: DC3D's
    function arrow(fig) {
      var B = fig && fig.afkBody, W = B && B.bow; if (!W || !W.arrow) return null;
      var m0 = W.arrow.children[0], k = m0.getWorldScale(new T.Vector3()).y, m = new T.Mesh(m0.geometry, twin(m0.material)), G = new T.Group(), b = m0.geometry.boundingBox;
      m.rotation.set(-Math.PI / 2, 0, 0); m.position.set(0, 0, (b.min.y + b.max.y) / 2); G.add(m); G.scale.setScalar(k); G.name = 'afkFlyArrow'; m.castShadow = true; return G;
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
      var bg = c.mesh.geometry.attributes.position, top = F.h * npm, fo = c.fo, lo = [], hi = [], lb = [], hb = [], hq = hairOf(c.key, c.d);
      node.updateWorldMatrix(true, false); var M = new T.Matrix4().copy(node.matrixWorld).invert().multiply(fo.matrixWorld);
      for (var i = 0; i < bg.count; i++) {
        if (B.cloak && hq && hq[i]) continue; V1.fromBufferAttribute(bg, i).applyMatrix4(M);
        if (Math.abs(V1.x) > rq * 1.5) continue;
        if (V1.y >= 0 && V1.y < top * 0.3) lo.push(V1.z); else if (V1.y >= top * 0.42 && V1.y < top * 0.72) hi.push(V1.z);
      }
      if (B.cloak) { lb = lo.slice(); hb = hi.slice(); }
      // (over a cloak: its mantle, a lowered hood and the cloth count as the back)
      if (B.cloak) [B.cloak.CL, B.cloak.HO].forEach(function (O) { if (O) for (var i = 0; i < O.n; i++) { V1.set(O.P[i * 3], O.P[i * 3 + 1], O.P[i * 3 + 2]).applyMatrix4(M); if (Math.abs(V1.x) > rq * 1.5) continue; if (V1.y >= 0 && V1.y < top * 0.3) lo.push(V1.z); else if (V1.y >= top * 0.42 && V1.y < top * 0.72) hi.push(V1.z); } });
      var back = function (a, f) { if (a.length < 12) return null; a.sort(function (p, q) { return p - q; }); return a[Math.floor(a.length * (f || (B.cloak ? 0.3 : 0.06)))]; };   // (cloth gives: it is laid under the quiver, pinUnder)
      var zl = back(lo), zh = back(hi), gap = (B.cloak ? 0.004 : F.gap) * npm, yl = top * 0.15, yh = top * 0.57;
      if (B.cloak) { var bl9 = back(lb, 0.04), bh9 = back(hb, 0.04); if (bl9 != null && zl != null) zl = Math.min(zl, bl9 - 0.026 * npm); if (bh9 != null && zh != null) zh = Math.min(zh, bh9 - 0.026 * npm); }   // (never into the back under it: a broad back stood out beside the tube)
      if (zl == null) zl = zh; if (zh == null) zh = zl;
      // a tilt group: the quiver's line laid against both bands (its axis rq + gap off the back at each)
      var G = new T.Group(); G.name = 'afkQuiverTilt';
      if (zl != null) { var tn = Math.max(-0.5, Math.min(0.5, (zh - zl) / (yh - yl))); G.rotation.x = Math.atan(tn); G.position.z = zl - rq - gap - yl * tn; }
      G.add(P.m); node.add(G); B.gear.push(G);
      G.updateWorldMatrix(true, true); pinUnder(B, G, rq * 1.7, top * 0.75, rq);
      if (c.set.strap) strapOn(B, c, c.set.strap, tier, P.m, [cx, pb[1] + 0.6 * h, cz], [cx, pb[1] + 0.09 * h, cz]);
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
      // (with fingers: the book against the palm, its lower edge in the crook of the fingers, as one carries a book at one's side)
      var Hk = B.hands[1]; if (Hk) {
        var kb = Hk.mu, th = (pb[5] - pb[2]) * s * c.k / c.kb, ht = F.h * c.k / c.kb, M1 = Hk.M, at = [M1.rest[2].l[0] + 0.35 * M1.rest[2].l[1] - ht / 2, M1.frame.palm + th / 2], box = [[-ht / 2, -th / 2], [ht / 2, -th / 2], [ht / 2, th / 2], [-ht / 2, th / 2]];
        Hk.hold = handPose(Hk, window.AFKHands.grip(M1, function () { return box; }, { at: at, thumb: false }));
        G.position.copy(Hk.hold.c).addScaledVector(Hk.a, 0.02 * kb);
        G.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(Hk.d, Hk.n), Hk.d.clone().negate(), Hk.n.clone().negate()));
      }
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
      // (its ring in the closed fist)
      if (B.hands[1]) { B.hands[1].hold = gripRod(B.hands[1], 0.007); G.position.copy(B.hands[1].hold.c); }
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
      B.censer = { g: G, F: F, at0: G.position.clone(), len: len * wk, com: 0.72 * len * wk, rad: rad, hull: hull, el: c.Al.el, p: null, v: new T.Vector3(), piv: null, t: null, fo: c.fo,
        glow: P.m.material.userData.glow, glow0: F.glow, lamp: !!F.lamp, flick: 1 };
      B.shown.censer = name;
      return true;
    }
    var CQ = new T.Quaternion(), CR = new T.Quaternion(), CU = new T.Vector3(0, -1, 0), CP = new T.Vector3(), CA = new T.Vector3(), CB = new T.Vector3(), CD = new T.Vector3(), CE = new T.Vector3(), CV = new T.Vector3();
    // the lowest point of the censer hung from the ring at height y along the unit direction d (the figure's heading kept)
    function censerLow(C, d, y) { CR.setFromUnitVectors(CU, d).multiply(C.head); var lo = 1e9; for (var i = 0; i < C.hull.length; i++) lo = Math.min(lo, CV.copy(C.hull[i]).applyQuaternion(CR).y); return y + lo; }
    function swingCenser(B, dt, floorY) {
      var C = B.censer; if (!C) return;
      var G = C.g, par = G.parent; G.position.copy(C.at0); par.updateWorldMatrix(true, false);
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
      if (up > 0) { CV.copy(CP); CV.y += up; G.position.copy(par.worldToLocal(CV)); } else G.position.copy(C.at0);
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
      var yT = c.J.hips.y - 0.0 * k, list = [], yL = 1e9, i, j, cl = c.d.skirt ? b64(c.d.skirt, Uint8Array) : null;   // (a file's `skirt`: which points are the cloth - not the trousers under it: looks/skirtcloth.py)
      for (i = 0; i < n; i++) {
        var w = 0; for (j = 0; j < 4; j++) if (si.getComponent(i, j) === hh) w += sw.getComponent(i, j);
        if (w < 0.55 || pa.getY(i) > yT || cl && !cl[i]) continue;
        list.push([i, w]); yL = Math.min(yL, pa.getY(i));
      }
      if (list.length < 200 || yT - yL < 0.15 * k) return;
      var N = new Uint16Array(n * 4), Wt = new Float32Array(n * 4), nb = c.mesh.skeleton.bones.length;
      for (i = 0; i < n * 4; i++) { N[i] = si.array[i]; Wt[i] = sw.array[i] / 255; }
      var first = {};   // (hips' and next bone's shares before the panels took theirs)
      list.forEach(function (e) {
        var v = e[0], u = Math.min(1, (yT - pa.getY(v)) / (0.45 * (yT - yL))), r0 = u * u * (3 - 2 * u), bi = -1, bw = 0;
        for (var j = 0; j < 4; j++) { var h = si.getComponent(v, j); if (h !== hh && sw.getComponent(v, j) > bw) { bw = sw.getComponent(v, j); bi = h; } }
        var a = Math.atan2(pa.getX(v), pa.getZ(v) - c.J.hips.z), cz = Math.cos(a), sx = Math.sin(a), H = 1 - bw; first[v] = [H, bw];
        N[v * 4] = hh; Wt[v * 4] = H * (1 - r0); N[v * 4 + 1] = bi < 0 ? hh : bi; Wt[v * 4 + 1] = bw * (1 - r0);   // (no thigh in the hem: points of the two legs side by side tore the cloth to spikes when they lay apart)
        N[v * 4 + 2] = nb + (cz >= 0 ? 0 : 1); Wt[v * 4 + 2] = r0 * cz * cz; N[v * 4 + 3] = nb + (sx >= 0 ? 2 : 3); Wt[v * 4 + 3] = r0 * sx * sx;
      });
      var ng = new T.BufferGeometry(); for (var kk in g.attributes) ng.setAttribute(kk, g.attributes[kk]);
      ng.setAttribute('skinIndex', new T.BufferAttribute(N, 4)); ng.setAttribute('skinWeight', new T.BufferAttribute(Wt, 4)); ng.setIndex(g.index); ng.boundingBox = g.boundingBox; ng.boundingSphere = g.boundingSphere;
      var hips = c.r.hips, mk = function (x, z) { var b = new T.Bone(); b.name = 'afkSkirt'; hips.add(b); b.position.copy(hips.worldToLocal(c.fo.localToWorld(V1.set(x * k, yT, c.J.hips.z + z * k)))); b.updateMatrixWorld(true); return b; };
      var bs = [mk(0, 0.09), mk(0, -0.09), mk(0.13, 0), mk(-0.13, 0)];
      var all = c.mesh.skeleton.bones.concat(bs); c.mesh.geometry = ng; c.mesh.bind(new T.Skeleton(all), c.mesh.matrixWorld);
      B.skirt = { b: bs, a: [0, 0, 0, 0], v: [0, 0, 0, 0], hips: hips, legs: [[c.Lr.hip, c.Lr.knee], [c.Ll.hip, c.Ll.knee]], rest: null, last: null, vel: null, acc: new T.Vector3(), t: null, geo: ng, n: list.length, nh: hh, first: first };
      if (B.headSkin) B.headSkin.g = ng;
      if (cl) fallNet(B, c, list, yT, yL);
    }
    // the same cloth when the figure falls: four stiff panels stood round a lying body like a barrel, and one looked into it from the feet.
    // There it hangs on a net of points round the waist, NR rows of NS, that gravity lays on the legs (capsules along the bones, whether the body has
    // legs drawn under its robe or not) and on the ground: lengths held, folds free. Each point of the net carries the cloth near it as a bone does; the two top
    // rows stay with the hips. Worked out when the body is put on, used from the first moment of the fall on; the panels take over again if it stands up
    var NS = 28, NR = 9, NV = [0, 1, 2, 3, 4, 5].map(function () { return new T.Vector3(); }), NM = new T.Matrix4(), NM2 = new T.Matrix4(), NQ = new T.Quaternion();
    function fallNet(B, c, list, yT, yL) {
      var C = B.skirt, k = c.k, cz = c.J.hips.z, ng = C.geo, pa = ng.attributes.position, nn = NS * NR, rad = new Float32Array(nn), cnt = new Float32Array(nn), P0 = new Float32Array(nn * 3), nb = c.mesh.skeleton.bones.length, i, s, r;
      var where = function (v) { return [((Math.atan2(pa.getX(v), pa.getZ(v) - cz) / (2 * Math.PI)) % 1 + 1) % 1 * NS, (yT - pa.getY(v)) / (yT - yL) * (NR - 1)]; };
      list.forEach(function (e) { var w = where(e[0]), q = Math.round(w[1]) * NS + Math.round(w[0]) % NS; rad[q] += Math.hypot(pa.getX(e[0]), pa.getZ(e[0]) - cz); cnt[q]++; });
      for (i = 0; i < nn; i++) if (cnt[i]) rad[i] /= cnt[i];
      for (var it = 0; it < 40; it++) for (r = 0; r < NR; r++) for (s = 0; s < NS; s++) {   // (where the coat is open: as its neighbours)
        i = r * NS + s; if (cnt[i]) continue; var a = 0, b = 0;
        [r * NS + (s + 1) % NS, r * NS + (s + NS - 1) % NS, r ? i - NS : -1, r < NR - 1 ? i + NS : -1].forEach(function (q) { if (q >= 0 && rad[q] > 0) { a += rad[q]; b++; } }); if (b) rad[i] = a / b;
      }
      for (r = 0; r < NR; r++) for (s = 0; s < NS; s++) { i = r * NS + s; var an = s / NS * 2 * Math.PI; P0[i * 3] = Math.sin(an) * rad[i]; P0[i * 3 + 1] = yT - r / (NR - 1) * (yT - yL); P0[i * 3 + 2] = cz + Math.cos(an) * rad[i]; }
      // the cloth's shares: of the four net points round it; above the third row the old ones (hips, chest) blend in
      var si = ng.attributes.skinIndex, sw = ng.attributes.skinWeight, N2 = si.array.slice(), W2 = sw.array.slice();
      list.forEach(function (e) {
        var v = e[0], w = where(v), s0 = Math.floor(w[0]) % NS, s1 = (s0 + 1) % NS, f = w[0] - Math.floor(w[0]), o = v * 4;
        if (w[1] < 2) { var t = w[1] / 2; t = t * t * (3 - 2 * t); var h = 0, bi = N2[o + 1], bw = 0, g0 = C.first[v] || [1, 0]; h = g0[0]; bw = g0[1]; N2[o + 1] = bi; W2[o] = h * (1 - t); W2[o + 1] = bw * (1 - t); N2[o + 2] = nb + 2 * NS + s0; W2[o + 2] = t * (1 - f); N2[o + 3] = nb + 2 * NS + s1; W2[o + 3] = t * f; return; }
        var r0 = Math.min(NR - 2, Math.floor(w[1])), y = Math.min(1, w[1] - r0);
        [[r0, s0, (1 - y) * (1 - f)], [r0, s1, (1 - y) * f], [r0 + 1, s0, y * (1 - f)], [r0 + 1, s1, y * f]].forEach(function (q, j) { N2[o + j] = nb + q[0] * NS + q[1]; W2[o + j] = q[2]; });
      });
      C.net = { cl: b64(c.d.skirt, Uint8Array), more: c.d.fall ? b64(c.d.fall, Uint16Array) : [], yCut: yT - 0.13 * k, P0: P0, N2: N2, W2: W2, k: k, sk: c.mesh.skeleton, bind: c.mesh.bindMatrix.clone(), legs: [[c.Lr.hip, c.Lr.knee, c.Lr.ankle], [c.Ll.hip, c.Ll.knee, c.Ll.ankle]], fo: c.fo };
    }
    // the net's own frame at a point: along the ring, down the cloth, out of it
    function netFrame(P, i, out) {
      var r = Math.floor(i / NS), s = i % NS, a = r * NS + (s + 1) % NS, b = r * NS + (s + NS - 1) % NS, u = r ? i - NS : i, d = r < NR - 1 ? i + NS : i;
      NV[0].set(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); NV[1].set(P[u * 3] - P[d * 3], P[u * 3 + 1] - P[d * 3 + 1], P[u * 3 + 2] - P[d * 3 + 2]);
      NV[1].normalize(); NV[0].addScaledVector(NV[1], -NV[0].dot(NV[1])); if (NV[0].lengthSq() < 1e-8) return false;
      NV[0].normalize(); NV[2].crossVectors(NV[0], NV[1]); out.setFromRotationMatrix(NM.makeBasis(NV[0], NV[1], NV[2])); return true;
    }
    function netOn(B) {
      var C = B.skirt, L = C.net, nn = NS * NR, sk = L.sk, i, j; C.hips.updateWorldMatrix(true, true); C.b.forEach(function (b) { b.updateWorldMatrix(true, false); }); sk.update();
      if (!L.bones) {
        L.bones = []; L.inv = []; L.q0 = []; L.rest = []; L.down = new Float32Array(nn);
        for (i = 0; i < nn; i++) {
          var b = new T.Bone(); b.name = 'afkNet'; b.matrixAutoUpdate = false; L.bones.push(b); L.inv.push(new T.Matrix4().makeTranslation(L.P0[i * 3], L.P0[i * 3 + 1], L.P0[i * 3 + 2]).premultiply(L.bind).invert());
          L.q0.push(netFrame(L.P0, i, NQ) ? NQ.clone().invert() : new T.Quaternion());
        }
        // the lengths: down, along the ring, the two slants; [a, b, length, least share, most share]
        var link = function (a, b, lo, hi) { L.rest.push([a, b, Math.hypot(L.P0[a * 3] - L.P0[b * 3], L.P0[a * 3 + 1] - L.P0[b * 3 + 1], L.P0[a * 3 + 2] - L.P0[b * 3 + 2]), lo, hi]); };
        for (var r = 1; r < NR; r++) for (var s = 0; s < NS; s++) { var q = r * NS + s, n = r * NS + (s + 1) % NS; link(q - NS, q, 0.94, 1.01); L.down[q] = L.rest[L.rest.length - 1][2]; link(q, n, 0.55, 1.02); link(q - NS, n, 0.6, 1.05); link(n - NS, q, 0.6, 1.05); if (r > 1) link(q - 2 * NS, q, 0.72, 1.02); }
      }
      // where the panels have them now
      var P = L.P = new Float32Array(nn * 3), v = NV[3], w = NV[4], nh = C.nh, np = sk.bones.length - 4;
      for (i = 0; i < nn; i++) {
        var u = Math.min(1, Math.floor(i / NS) / (NR - 1) / 0.45), r0 = u * u * (3 - 2 * u), a = i % NS / NS * 2 * Math.PI, cs = Math.cos(a), sn = Math.sin(a); w.set(0, 0, 0);
        [[nh, 1 - r0], [np + (cs >= 0 ? 0 : 1), r0 * cs * cs], [np + (sn >= 0 ? 2 : 3), r0 * sn * sn]].forEach(function (e) { v.set(L.P0[i * 3], L.P0[i * 3 + 1], L.P0[i * 3 + 2]).applyMatrix4(L.bind).applyMatrix4(sk.boneInverses[e[0]]).applyMatrix4(sk.bones[e[0]].matrixWorld); w.addScaledVector(v, e[1]); });
        P[i * 3] = w.x; P[i * 3 + 1] = w.y; P[i * 3 + 2] = w.z;
      }
      L.O = P.slice(); if (C.vel) for (i = 0; i < nn; i++) for (j = 0; j < 3; j++) L.O[i * 3 + j] -= C.vel.getComponent(j) * 0.01;
      netBones(L);
    }
    // a fallen body's own rig, put on while it is down: the net's bones, and three between hips and chest - thrown down, the chest often lies turned far round
    // against the hips, and points shared by the two alone were drawn in to a wrung rag there: here each step round the waist takes a quarter of the turn
    function fallOn(B) {
      var F = B.fall, m = B.mesh, L = B.skirt && B.skirt.net, i, j; if (L) netOn(B);
      if (!F) {
        var g0 = m.geometry, g = new T.BufferGeometry(), sk = m.skeleton, N = L ? L.N2 : new Uint16Array(g0.attributes.skinIndex.array), W = L ? L.W2 : g0.attributes.skinWeight.array.slice(), n = g0.attributes.position.count;
        var nb = sk.bones.length + (L ? L.bones.length : 0), hh = 0, ht = 1, one = g0.attributes.skinWeight.normalized ? 255 : 1, names = sk.bones.map(function (b) { return b.name; }); hh = names.indexOf('afkBody:hips'); ht = names.indexOf('afkBody:torsoIn');
        F = B.fall = { g0: g0, sk0: sk, g: g, hh: hh, ht: ht, W: null };
        if (L) one = 1;
        if (hh >= 0 && ht >= 0 && B.e.rig.torso && !B.shown.strap && !B.cloak) {   // (a strap or a cloak lies on the body by the plain two)
          for (i = 0; i < n; i++) {
            var a = -1, b = -1; for (j = 0; j < 4; j++) { var q = i * 4 + j; if (W[q] > 0.004 * one) { if (N[q] === hh && a < 0) a = q; else if (N[q] === ht && b < 0) b = q; } }
            if (a < 0 || b < 0) continue; var sum = W[a] + W[b], t = W[b] / sum * 4, r = Math.min(3, Math.floor(t)), f = t - r; N[a] = r ? nb + r - 1 : hh; N[b] = r < 3 ? nb + r : ht; W[b] = one === 1 ? sum * f : Math.round(sum * f); W[a] = sum - W[b];
          }
          F.W = [0, 1, 2].map(function () { var b1 = new T.Bone(); b1.name = 'afkWaist'; b1.matrixAutoUpdate = false; return b1; });
        }
        Object.keys(g0.attributes).forEach(function (a1) { if (a1 !== 'skinIndex' && a1 !== 'skinWeight') g.setAttribute(a1, g0.attributes[a1]); }); g.setIndex(L ? fallIndex(L, g0) : g0.index); g.boundingSphere = g0.boundingSphere; g.boundingBox = g0.boundingBox;
        g.setAttribute('skinIndex', new T.BufferAttribute(N, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4, one !== 1));
        var id = (F.W || []).map(function () { return new T.Matrix4(); }); F.sk = new T.Skeleton(sk.bones.concat(L ? L.bones : [], F.W || []), sk.boneInverses.concat(L ? L.inv : [], id));
      }
      m.geometry = F.g; m.skeleton = F.sk; waist(B);
    }
    // the triangles of a fallen coat: without those that tie it to a leg or a boot (a model is one grown-together skin: drawn out they were flat sheets from hem to
    // boot), and with the file's `fall`: closed legs inside the coat, drawn only then - standing nothing is changed
    function fallIndex(L, g0) {
      var ix = g0.index.array, p = g0.attributes.position, out = [], cl = L.cl;
      for (var i = 0; i < ix.length; i += 3) { var a = ix[i], b = ix[i + 1], e = ix[i + 2], n = (cl[a] ? 1 : 0) + (cl[b] ? 1 : 0) + (cl[e] ? 1 : 0); if (n && n < 3 && Math.min(p.getY(a), p.getY(b), p.getY(e)) < L.yCut) continue; out.push(a, b, e); }
      for (i = 0; i < L.more.length; i++) out.push(L.more[i]);
      return new T.BufferAttribute(p.count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1);
    }
    function fallOff(B) { var F = B.fall; if (F) { B.mesh.geometry = F.g0; B.mesh.skeleton = F.sk0; F.off = 0; F.at = null; } }
    function fallFree(B) {
      var F = B.fall; if (!F) return; fallOff(B); F.sk.dispose();
      ['position', 'normal', 'tangent', 'uv', 'color'].forEach(function (a) { if (F.g.attributes[a] && F.g.attributes[a] === F.g0.attributes[a]) F.g.deleteAttribute(a); }); if (F.g.index === F.g0.index) F.g.setIndex(null); F.g.dispose(); B.fall = null;
    }
    // and then it is this body's own skin that lies on the ground (DC3D's lift knows only its own figure): the points furthest out, by the bone that leads them, in 42
    // directions - not the falling cloth, which finds the ground itself - and the helm's. Raised at once where one is under the ground, let down on it once a joint of the fall is down
    function rest(B, dt) {
      var F = B.fall, E = B.e, C = E.chain; if (!F || !C || !C.p) return; var g = F.g, pa = g.attributes.position, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, i, j, d, ND = 42;
      var far = function (list, x, set) { for (d = 0; d < ND; d++) { var y = 1 - 2 * (d + 0.5) / ND, w = Math.sqrt(1 - y * y), a = d * 2.39996, dx = w * Math.cos(a), dz = w * Math.sin(a), b = -1e9, bi = -1; for (var q = 0; q < list.length; q++) { var z = x.getX(list[q]) * dx + x.getY(list[q]) * y + x.getZ(list[q]) * dz; if (z > b) { b = z; bi = list[q]; } } if (bi >= 0) set[bi] = 1; } };
      if (!F.low) {
        var by = {}, cl = B.skirt && B.skirt.net && B.skirt.net.cl, set = {}; for (i = 0; i < pa.count; i++) { if (cl && cl[i]) continue; var m = 0; for (j = 1; j < 4; j++) if (sw[i * 4 + j] > sw[i * 4 + m]) m = j; (by[si[i * 4 + m]] = by[si[i * 4 + m]] || []).push(i); }
        Object.keys(by).forEach(function (b) { far(by[b], pa, set); }); F.low = Object.keys(set).map(Number); F.M = F.sk.bones.map(function () { return new T.Matrix4(); });
        F.helm = B.gear.filter(function (h) { return h.isMesh && !h.isSkinnedMesh && h.name === 'afkGear:' + B.shown.helm; })[0] || null; if (F.helm) { var all = [], s2 = {}; for (i = 0; i < F.helm.geometry.attributes.position.count; i++) all.push(i); far(all, F.helm.geometry.attributes.position, s2); F.helmP = Object.keys(s2).map(Number); }
      }
      E.holder.updateMatrixWorld(true); waist(B); var y0 = E.holder.matrixWorld.elements[13], one = g.attributes.skinWeight.normalized ? 1 / 255 : 1, lo = 1e9, sc = E.root.parent.getWorldScale(NV[0]).y, net = B.skirt && B.skirt.net ? B.skirt.net.sk.bones.length : 1e9, nw = F.sk.bones.length - (F.W ? 3 : 0);
      for (i = 0; i < F.M.length; i++) if (i < net || i >= nw) F.M[i].multiplyMatrices(F.sk.bones[i].matrixWorld, F.sk.boneInverses[i]).multiply(B.mesh.bindMatrix);
      F.low.forEach(function (v) { var x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v), h = 0; for (var q = 0; q < 4; q++) { var w = sw[v * 4 + q] * one; if (w > 0) { var e = F.M[si[v * 4 + q]].elements; h += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); } } if (h < lo) lo = h; });
      if (F.helm) { var hp = F.helm.geometry.attributes.position, e = F.helm.matrixWorld.elements; F.helmP.forEach(function (v) { lo = Math.min(lo, e[1] * hp.getX(v) + e[5] * hp.getY(v) + e[9] * hp.getZ(v) + e[13]); }); }
      var need = (y0 - lo) / sc, base = E.root.position.y - (F.at === E.root.position.y ? F.off || 0 : 0), full = need + E.root.position.y - base, onF = C.p.some(function (p) { return p.x.y <= p.r + 0.004; });
      if (full < 0) { var o = Math.min(0, F.off || 0), t = onF ? full : 0; full = o + (t - o) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 0); }
      F.off = full; E.root.position.y = F.at = base + full; E.root.updateMatrixWorld(true); waist(B);
    }
    function waist(B) {
      var F = B.fall; if (!F || !F.W) return; var h = F.sk0.bones[F.hh], t = F.sk0.bones[F.ht], v = NV[0], sc = NV[1], q1 = Q1; t.updateWorldMatrix(true, false); h.updateWorldMatrix(true, false);
      F.q = F.q || [new T.Quaternion(), new T.Quaternion()];
      NM.copy(t.matrixWorld).multiply(F.sk0.boneInverses[F.ht]).decompose(v, F.q[1], sc); NM.copy(h.matrixWorld).multiply(F.sk0.boneInverses[F.hh]); NM2.copy(NM).invert(); NM.decompose(v, F.q[0], sc);
      var J = B.e.rig.torso.getWorldPosition(NV[2]), p = NV[3].copy(J).applyMatrix4(NM2);   // (the joint, now and as bound: both bones have it in the same place)
      F.W.forEach(function (b, i) { q1.slerpQuaternions(F.q[0], F.q[1], (i + 1) / 4); v.copy(p).multiply(sc).applyQuaternion(q1); v.subVectors(J, v); b.matrixWorld.compose(v, q1, sc); });
    }
    function fallCloth(B, dt) {
      var C = B.skirt, L = C.net;
      var P = L.P, O = L.O, nn = NS * NR, k = L.k, nh = C.nh, sk = L.sk, i, j, q, it, sub = Math.max(1, Math.min(5, Math.ceil(dt / 0.01))), h = dt / sub, v = NV[3];
      C.hips.updateWorldMatrix(true, true); NM2.copy(sk.bones[nh].matrixWorld).multiply(sk.boneInverses[nh]).multiply(L.bind);
      var floor = L.fo.getWorldPosition(v).y + 0.028 * k, caps = [], J = L.legs.map(function (l) { return l.map(function (n) { n.updateWorldMatrix(true, false); return n.getWorldPosition(new T.Vector3()); }); });
      caps.push([J[0][0], J[1][0], 0.12 * k, 0.12 * k]); J.forEach(function (l) { caps.push([l[0], l[1], 0.115 * k, 0.095 * k]); caps.push([l[1], l[2], 0.095 * k, 0.075 * k]); });
      var th = B.e.rig.torso && B.e.rig.neck; if (th) caps.push([B.e.rig.torso.getWorldPosition(new T.Vector3()), B.e.rig.neck.getWorldPosition(new T.Vector3()), 0.14 * k, 0.15 * k]);   // (flung up it lies on the chest, not in it)
      for (var st = 0; st < sub; st++) {
        for (i = 2 * NS; i < nn; i++) for (j = 0; j < 3; j++) {
          q = i * 3 + j; var low = P[i * 3 + 1] < floor + 0.004 * k, vel = (P[q] - O[q]) * (low && j !== 1 ? 0.6 : 0.96); if (vel > 0.022) vel = 0.022; else if (vel < -0.022) vel = -0.022;
          O[q] = P[q]; P[q] += vel - (j === 1 ? 9.8 * UPM * h * h : 0);
        }
        for (i = 0; i < 2 * NS; i++) { v.set(L.P0[i * 3], L.P0[i * 3 + 1], L.P0[i * 3 + 2]).applyMatrix4(NM2); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
        for (it = 0; it < 5; it++) {
          for (q = 0; q < L.rest.length; q++) {
            var e = L.rest[q], a = e[0] * 3, b = e[1] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, to = len > e[2] * e[4] ? e[2] * e[4] : len < e[2] * e[3] ? e[2] * e[3] : 0; if (!to) continue;
            var fa = e[0] < 2 * NS, fb = e[1] < 2 * NS; if (fa && fb) continue; var m = (len - to) / len, ma = fa ? 0 : fb ? m : m / 2, mb = fb ? 0 : fa ? m : m / 2;
            P[a] += dx * ma; P[a + 1] += dy * ma; P[a + 2] += dz * ma; P[b] -= dx * mb; P[b + 1] -= dy * mb; P[b + 2] -= dz * mb;
          }
          for (i = 2 * NS; i < nn; i++) {
            q = i * 3;
            for (j = 0; j < caps.length; j++) {
              var cp = caps[j], A = cp[0], Z = cp[1], ex = Z.x - A.x, ey = Z.y - A.y, ez = Z.z - A.z, px = P[q] - A.x, py = P[q + 1] - A.y, pz = P[q + 2] - A.z, t = (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
              px -= ex * t; py -= ey * t; pz -= ez * t; var R = cp[2] + (cp[3] - cp[2]) * t, d2 = px * px + py * py + pz * pz; if (d2 >= R * R || d2 < 1e-10) continue;
              var f = R / Math.sqrt(d2) - 1; P[q] += px * f; P[q + 1] += py * f; P[q + 2] += pz * f;
            }
            if (P[q + 1] < floor) P[q + 1] = floor;
          }
        }
        for (i = 2 * NS; i < nn; i++) {   // (last, from the waist down: no piece longer than it is - thrown, the cloth drew out into stripes)
          a = (i - NS) * 3; b = i * 3; var most = L.down[i] * 1.03; dx = P[b] - P[a]; dy = P[b + 1] - P[a + 1]; dz = P[b + 2] - P[a + 2]; len = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (len > most) { m = most / len; P[b] = P[a] + dx * m; P[b + 1] = P[a + 1] + dy * m; P[b + 2] = P[a + 2] + dz * m; if (P[b + 1] < floor) P[b + 1] = floor; }
        }
      }
      netBones(L);
    }
    function netBones(L) {
      var P = L.P, v = NV[3], sc = L.fo.getWorldScale(v).x;
      for (var i = 0; i < NS * NR; i++) {
        var bn = L.bones[i]; if (netFrame(P, i, NQ)) (bn.afkQ || (bn.afkQ = new T.Quaternion())).copy(NQ).multiply(L.q0[i]);
        bn.matrixWorld.compose(NV[5].set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), bn.afkQ || NQ.identity(), v.set(sc, sc, sc));
      }
    }
    var SG = new T.Vector3(), SV = new T.Vector3(), SW = new T.Vector3();
    function swingSkirt(B, dt, t, st) {
      var C = B.skirt; if (!C || !(dt > 0)) return;
      dt = Math.min(dt, 0.05);
      if (C.net && DOWN[st]) return fallCloth(B, dt);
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
        // (`open`, a fight3d.js row's `skirt`: for deep steps. The cloth between two panels goes half with each: a thigh forward and outward came through it there)
        if (C.open) { var i0 = 2 + (l ? 0 : 1); leg[0] = Math.max(leg[0], f * (0.75 + 0.3 * C.open)); leg[1] = Math.max(leg[1], -f * (0.75 + 0.2 * C.open)); leg[i0] = Math.max(leg[i0], C.open * (Math.max(0, o) + 0.35 * Math.abs(f))); }
      }
      // (fallen: the cloth lies with the body, only a drawn-up knee still lifts it a little)
      if (DOWN[st]) { gz = gx = 0; leg = leg.map(function (a) { return Math.min(0.3, a * 0.4); }); }
      var air = DOWN[st] ? 0 : 0.018 * Math.sin(t * 1.9) + 0.012 * Math.sin(t * 3.1 + 1), tg = [gz * 0.7 + air, -gz * 0.7 - air * 0.6, gx * 0.6 + air * 0.7, -gx * 0.6 + air * 0.5];
      for (var i = 0; i < 4; i++) {
        var lo = Math.min(0.9 + 0.25 * (C.open || 0), leg[i]), want = Math.max(lo, Math.max(-0.05, Math.min(0.4, tg[i])));
        C.v[i] += (55 * (want - C.a[i]) - 6.5 * C.v[i]) * dt; C.a[i] += C.v[i] * dt;
        var least = C.hug ? lo * (0.8 + 0.25 * C.hug) - 0.05 * (1 - C.hug) : lo * 0.8 - 0.05;   // (hug, walk3d.js: the cloth lies on the knee that lifts it)
        if (C.a[i] < least) { C.a[i] = least; if (C.v[i] < 0) C.v[i] = 0; }
        if (C.a[i] > 0.95 + 0.25 * (C.open || 0)) { C.a[i] = 0.95 + 0.25 * (C.open || 0); C.v[i] = 0; }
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
      var m = new T.SkinnedMesh(g, material('gear_' + name, d, c.chest || 2, { noTint: true, side: T.DoubleSide, ns: 1, unit: 1 / k }));
      m.material.envMapIntensity = 0.4;   // (wool: the portraits' bright studio room greyed its dark red)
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
    // the cape of a body lying on the ground: what its three bones carry under the ground is laid on it (its own copy of the points moved, put back when the body is up)
    function capeFlat(B, down) {
      var C = B.cape, m = B.gear.filter(function (g) { return g.isSkinnedMesh && g.name === 'afkGear:' + B.shown.cape; })[0]; if (!m) return; var pa = m.geometry.attributes.position;
      if (!down) { if (C.flat) { pa.array.set(C.flat); pa.needsUpdate = true; C.flat = null; } return; }
      if (!C.flat) C.flat = pa.array.slice(); m.updateWorldMatrix(true, true); var P0 = C.flat, sk = m.skeleton, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, k = C.wk, fl = B.e.holder.matrixWorld.elements[13] + 0.004 * k;
      var M = sk.bones.map(function (b, i) { b.updateWorldMatrix(true, false); return new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).multiply(m.bindMatrix).elements; });
      for (var i = 0; i < pa.count; i++) {
        var a = 0, b = 0, c = 0, d = 0, x = P0[i * 3], y = P0[i * 3 + 1], z = P0[i * 3 + 2]; for (var j = 0; j < 4; j++) { var w = sw.getComponent(i, j); if (w > 0) { var e = M[si.getComponent(i, j)]; a += w * e[1]; b += w * e[5]; c += w * e[9]; d += w * e[13]; } }
        var h = a * x + b * y + c * z + d, u = fl + 0.012 * k - h, r = u > 0 ? (u - 0.012 * k * u / (u + 0.02 * k)) / Math.max(1e-6, a * a + b * b + c * c) : 0;   // (deeper points stay the lower ones: its two sides never lie in one plane)
        pa.array[i * 3] = x + a * r; pa.array[i * 3 + 1] = y + b * r; pa.array[i * 3 + 2] = z + c * r;
      }
      pa.needsUpdate = true;
    }
    // ---------------------------------------------------------------- the cloak (a set's `cloak`, with `hoodUp` / `hoodDown`)
    // Three pieces of one garment in one frame (metres of the design body, the origin at the neck joint): the mantle with the cloth below it, and the
    // hood raised or thrown back. The mantle and hood are laid over the body's own shoulders at the bind and carried by the body's own weights there;
    // what of the body stands out through them (the pauldrons) is drawn in under them, the long hair laid over the lowered hood or kept inside the
    // raised one. The cloth is a net of points hung from the mantle: gravity, its own lengths, kept off the body's points and the ground, pinned
    // under the quiver, drawn softly back to how it hung at the bind (an arm drawn back swept it to one side, and nothing brought it round again). It hangs open behind the arms (`open`: how far round from the front it begins, radians), so they move free of it.
    var CLK = { nc: 15, nr: 9 };
    // a map of directions from a middle: the furthest (or nearest) of the points in each cell, gaps filled from the cells beside
    function dirMap(list, C, far) {
      var NT = 24, NP = 48, m = new Float32Array(NT * NP).fill(-1), i, j, k;
      var cell = function (x, y, z, r) { return Math.min(NT - 1, Math.floor(Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI * NT)) * NP + Math.floor((Math.atan2(x, z) / Math.PI + 1) / 2 * NP) % NP; };
      for (i = 0; i < list.length; i += 3) { var x = list[i] - C.x, y = list[i + 1] - C.y, z = list[i + 2] - C.z, r = Math.hypot(x, y, z); if (r < 1e-6) continue; var b = cell(x, y, z, r); if (m[b] < 0 || (far ? r > m[b] : r < m[b])) m[b] = r; }
      for (k = 0; k < 1; k++) { var q = m.slice(); for (i = 1; i < NT - 1; i++) for (j = 0; j < NP; j++) { var a = i * NP + j; if (m[a] >= 0) continue; var L = m[i * NP + (j + 1) % NP], R = m[i * NP + (j + NP - 1) % NP], U = m[a - NP], D = m[a + NP]; if (L >= 0 && R >= 0) q[a] = (L + R) / 2; else if (U >= 0 && D >= 0) q[a] = (U + D) / 2; } m = q; }
      // (read smoothly between the cells' middles)
      return function (x, y, z, r) {
        var t = Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI * NT - 0.5, p = (Math.atan2(x, z) / Math.PI + 1) / 2 * NP - 0.5, t0 = Math.floor(t), p0 = Math.floor(p), s = 0, w = 0;
        for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) { var ti = Math.max(0, Math.min(NT - 1, t0 + a)), v = m[ti * NP + (p0 + b + NP) % NP], q = (a ? t - t0 : 1 - t + t0) * (b ? p - p0 : 1 - p + p0); if (v >= 0) { s += v * q; w += q; } }
        return w > 0.3 ? s / w : -1;
      };
    }
    // (a generator, as attach is: a fifth of a second of work, let go of between its parts)
    function* wearCloak(B, c, set, up) {
      var d = gdata(set.cloak), hn = up ? set.hoodUp : set.hoodDown, dh = gdata(hn); if (!d) return;
      var F = fitOf(set, 'cloak'), k = c.k, J = c.J, hosts = c.d.hosts, bg = B.headSkin.g, bp = B.mesh.geometry.attributes.position, bsi = bg.attributes.skinIndex, bsw = bg.attributes.skinWeight, hair = hairOf(c.key, c.d), nb = bp.count, i, j, q;
      var iT = hosts.indexOf('torsoIn'), iN = hosts.indexOf('neck'), iH = hosts.indexOf('head'), iHp = hosts.indexOf('hips'), iSr = hosts.indexOf('sh-1'), iSl = hosts.indexOf('sh1'), arm = {}; ['el-1', 'hand-1', 'el1', 'hand1'].forEach(function (n) { arm[hosts.indexOf(n)] = 1; });
      // the garment sized by the shoulders and the height of the neck (its design body's numbers in FIT)
      var sx = J.shR.distanceTo(J.shL) / (F.sh * k) * k, sy = J.neck.y / F.neck, N0 = J.neck, C = new T.Vector3(0, N0.y - 0.13 * k, N0.z);
      sx = sx * 0.65 + sy * 0.35;
      var load = function (dd, nm) { var g = geo('gear_' + nm, dd, 1, false).clone(), pa = g.attributes.position, P = new Float32Array(pa.count * 3), i; for (i = 0; i < pa.count; i++) { P[i * 3] = pa.getX(i) * sx + N0.x; var y0 = pa.getY(i); P[i * 3 + 1] = (nm === set.cloak && y0 < -0.3 ? -0.3 + (y0 + 0.3) * F.long : y0) * sy + N0.y; P[i * 3 + 2] = pa.getZ(i) * sx + N0.z; } return { g: g, P: P, n: pa.count, name: nm, d: dd }; };
      var CL = load(d, set.cloak), HO = dh ? load(dh, hn) : null, rig = b64(d.w, Uint8Array);   // (w: 255 the stiff mantle .. 0 the loose cloth)
      // the body's shoulders by direction (its hair, head and forearms left out), and the mantle and hood pushed out to clear them - by `give` at most
      var sh = [], bone = new Uint8Array(nb), low = N0.y - 0.42 * k;
      for (i = 0; i < nb; i++) { var bw = 0, wh = 0, wa = 0; for (j = 0; j < 4; j++) { var w = bsw.getComponent(i, j), s0 = bsi.getComponent(i, j); if (w > bw) { bw = w; bone[i] = s0; } if (s0 === iH) wh += w; if (arm[s0]) wa += w; } if (bp.getY(i) > low && wh < 0.3 && wa < 0.3 && !(hair && hair[i])) sh.push(bp.getX(i), bp.getY(i), bp.getZ(i)); }
      var body = dirMap(sh, C, true), push = function (O, free) { for (var i = 0; i < O.n; i++) { var x = O.P[i * 3] - C.x, y = O.P[i * 3 + 1] - C.y, z = O.P[i * 3 + 2] - C.z, r = Math.hypot(x, y, z), m = body(x, y, z, r), w = free ? free(i) : 1; if (m < 0 || !w) continue; var need = Math.min(F.give * k, m + F.gap * k - r); if (need > 0) { var f = 1 + need * w / r; O.P[i * 3] = C.x + x * f; O.P[i * 3 + 1] = C.y + y * f; O.P[i * 3 + 2] = C.z + z * f; } } };
      push(CL, function (i) { return rig[i] / 255; }); if (HO && !up) push(HO);
      yield; if (HO && up) { seatHood(B, c, HO, F); yield; }
      // the loose cloth: opened from the front, its width drawn behind the arms, and hung a little off the back
      var ax = N0.z + F.axis * k, open = F.open, top = -1e9, bot = 1e9;
      for (i = 0; i < CL.n; i++) {
        if (rig[i] > 251) continue;   // (leather)
        var X = CL.P[i * 3], Z = CL.P[i * 3 + 2] - ax, a = Math.atan2(X, Z), r1 = Math.hypot(X, Z), dn = Math.min(1, Math.max(0, (N0.y + 0.015 * k - CL.P[i * 3 + 1]) / (0.06 * k))), o1 = 0.12 + (open - 0.12) * smoothstep(dn), a2 = (a < 0 ? -1 : 1) * (o1 + Math.max(0, Math.abs(a) - 0.12) * (Math.PI - o1) / (Math.PI - 0.12));
        CL.P[i * 3] = Math.sin(a2) * r1; CL.P[i * 3 + 2] = ax + Math.cos(a2) * r1 * (1 - 0.25 * dn);
      }
      clearBack(CL, rig, sh.length ? bodyBack(bp, bsi, bsw, { a: arm, r: iSr, l: iSl }, iH, hair, nb, N0, k) : null, N0, k, F);
      yield;
      // under the garment: the body's points drawn in (the pauldrons), the hair inside a raised hood too, or laid over a lowered one
      var cov = [], covUp = [];
      var tri = function (O, out, ok) { var ix = O.g.index; for (var i = 0; i < ix.count; i += 3) { var a = ix.getX(i), b = ix.getX(i + 1), e = ix.getX(i + 2); if (ok && !(ok(a) && ok(b) && ok(e))) continue; for (var m = 0; m < 3; m++) out.push((O.P[a * 3 + m] + O.P[b * 3 + m] + O.P[e * 3 + m]) / 3); for (var v = 0; v < 3; v++) for (var m2 = 0; m2 < 3; m2++) out.push(O.P[[a, b, e][v] * 3 + m2]); } };
      tri(CL, cov, function (i) { return rig[i] > 251; }); covUp = cov.slice(); if (HO) tri(HO, covUp, up ? function (i) { return HO.P[i * 3 + 1] < N0.y + 0.03 * k; } : null);
      var inner = dirMap(up ? covUp : cov, C, false), gb = B.ownGeo || null, Pb;
      if (!gb) { gb = new T.BufferGeometry(); for (var at in bg.attributes) gb.setAttribute(at, bg.attributes[at]); gb.setAttribute('position', new T.BufferAttribute(new Float32Array(bg.attributes.position.array), 3)); gb.setIndex(bg.index); gb.boundingBox = bg.boundingBox; gb.boundingSphere = bg.boundingSphere; }
      Pb = gb.attributes.position; var under = 0, over = 0, hw = new Float32Array(nb); B.headSkin.w.forEach(function (e) { hw[e[0]] = e[1]; }); var fr1 = freeOf(c.d); if (fr1) for (i = 0; i < nb; i++) if (fr1[i] === 1) hw[i] = 1;   // (horns belong to the head though no hat measures them)
      for (i = 0; i < nb; i++) {
        var hx = Pb.getX(i) - C.x, hy = Pb.getY(i) - C.y, hz = Pb.getZ(i) - C.z, hr = Math.hypot(hx, hy, hz), isH = hair && hair[i], nape = up && (!hair || hair.guess) && hy < N0.y - C.y + 0.04 * k && hz < 0; if (hr > 0.6 * k || (isH && !up) || (!isH && !nape && (hw[i] > 0.05 || bone[i] === iN)) || arm[bone[i]]) continue;   // (nape: a body whose long hair has no mask of its own, under a raised hood)
        var lim = inner(hx, hy, hz, hr); if (!(lim > 0 && hr > lim - 0.004 * k)) continue;
        var f2 = Math.max(0.35, (lim - 0.004 * k) / hr); under++; Pb.setXYZ(i, C.x + hx * f2, C.y + hy * f2, C.z + hz * f2);
      }
      // (the back under the cloak drawn in a little from the neck to the waist, so no shirt shows between the leather's hem and the cloth; long hair without a mask flat to the neck under a raised hood)
      for (i = 0; i < nb; i++) {
        var by = Pb.getY(i), bz = Pb.getZ(i) - N0.z; if (bz > -0.01 * k || arm[bone[i]] || Math.abs(Pb.getX(i) - N0.x) > 0.24 * k) continue; var gs = up && hair && hair.guess;
        if (gs) { var nk = smoothstep((N0.y + 0.13 * k - by) / (0.05 * k)) * smoothstep((by - N0.y + 0.12 * k) / (0.08 * k)); bz *= 1 - 0.8 * nk; Pb.setX(i, N0.x + (Pb.getX(i) - N0.x) * (1 - 0.35 * nk)); }
        if (gs) bz *= 1 - 0.6 * smoothstep((C.y + 0.02 * k - by) / (0.06 * k)) * smoothstep((by - N0.y + 0.36 * k) / (0.12 * k)); else if (!(hair && hair[i]) && !(hw[i] > 0.05)) bz += Math.min(0.035 * k, -0.4 * bz) * smoothstep((N0.y - by) / (0.05 * k)) * smoothstep((by - N0.y + 0.38 * k) / (0.14 * k)); else continue;
        Pb.setZ(i, N0.z + bz);
      }
      yield; if (hair && !up) { over = layHair(Pb, hair, covUp, N0, k, F); yield; }
      B.ownGeo = B.mesh.geometry = gb; B.cloaked = { under: under, over: over };
      // the mantle's and the hood's weights: the body's own at the points nearest under them (no head or forearm), the raised hood going over to the head
      var near = []; for (i = 0; i < nb; i++) if (!(hair && hair[i]) && bp.getY(i) > low && bone[i] !== iH && !arm[bone[i]]) near.push(i);
      var cells = {}, cs = 0.05 * k, ck = function (x, y, z) { return Math.floor(x / cs) + ',' + Math.floor(y / cs) + ',' + Math.floor(z / cs); }; near.forEach(function (v) { var id = ck(bp.getX(v), bp.getY(v), bp.getZ(v)); (cells[id] = cells[id] || []).push(v); });
      var wOf = function (x, y, z, out) {
        for (var h = 0; h < hosts.length; h++) out[h] = 0; var s = 0, X = Math.floor(x / cs), Y = Math.floor(y / cs), Z = Math.floor(z / cs);
        for (var rr = 1; rr <= 3 && s < 1e-9; rr++) for (var a = -rr; a <= rr; a++) for (var b = -rr; b <= rr; b++) for (var e = -rr; e <= rr; e++) { var l = cells[(X + a) + ',' + (Y + b) + ',' + (Z + e)]; if (l) for (var m = 0; m < l.length; m++) { var v = l[m], dx = bp.getX(v) - x, dy = bp.getY(v) - y, dz = bp.getZ(v) - z, w = 1 / (dx * dx + dy * dy + dz * dz + 0.0006 * k * k); w *= w; s += w; for (var j = 0; j < 4; j++) out[bsi.getComponent(v, j)] += w * bsw.getComponent(v, j); } }
        // (the arms carry only its shoulders, never its front: an arm held out drew the mantle's corner off the chest to a cone)
        var ae = 0.95 * smoothstep((Math.abs(x - N0.x) / J.shL.distanceTo(J.shR) - 0.32) / 0.2); [iSr, iSl].forEach(function (h2) { out[iT] += out[h2] * (1 - ae); out[h2] *= ae; });
        if (!s) out[iT] = 1; else { var t = 0; for (h = 0; h < hosts.length; h++) { out[h] /= s; if (h === iN || h === iH || h === iHp || arm[h]) { out[iT] += out[h]; out[h] = 0; } t += out[h]; } for (h = 0; h < hosts.length; h++) out[h] /= t || 1; }
        return out;
      };
      var W8 = new Float32Array(hosts.length), skinOf = function* (O, more) {
        var si = new Uint16Array(O.n * 4), sw = new Float32Array(O.n * 4), memo = {};
        for (var i = 0; i < O.n; i++) {
          if (i % 100 === 99) yield;
          var id = Math.round(O.P[i * 3] / (0.004 * k)) + ',' + Math.round(O.P[i * 3 + 1] / (0.004 * k)) + ',' + Math.round(O.P[i * 3 + 2] / (0.004 * k)), W = memo[id] || (memo[id] = Array.from(wOf(O.P[i * 3], O.P[i * 3 + 1], O.P[i * 3 + 2], W8)));
          more(i, W, si, sw);
        }
        O.g.setAttribute('position', new T.BufferAttribute(O.P, 3)); O.g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); O.g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); O.g.computeBoundingBox(); O.g.computeBoundingSphere();
      };
      var best = function (W, n) { return W.map(function (w, h) { return [h, w]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n); };
      var hangs = function (O) { var m = new T.SkinnedMesh(O.g, material('gear_' + O.name, O.d, c.chest || 2, { noTint: true, side: T.DoubleSide, ns: 1, unit: 1 / k })); m.material.envMapIntensity = 0.5; inside(m.material); m.name = 'afkGear:' + O.name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.afkOwn = true; c.fo.add(m); m.updateMatrixWorld(true); B.gear.push(m); B.mats.push(m.material); return m; };
      // the net: its points' places at the bind (the cloth's own points by angle and height), the top row on the mantle's edge
      var nc = CLK.nc, nr = CLK.nr, S = new Float32Array(nc * nr * 3), Nw = new Float32Array(nc * nr), yT = N0.y - F.hang * k, PAR = [];
      for (i = 0; i < CL.n; i++) if (rig[i] < 240) { top = Math.max(top, CL.P[i * 3 + 1]); bot = Math.min(bot, CL.P[i * 3 + 1]); }
      top = Math.min(top, yT);
      var par = function (i) { var X = CL.P[i * 3], Z = CL.P[i * 3 + 2] - ax, a = Math.atan2(X, Z), u = a < 0 ? (2 * Math.PI + a) : a; return [Math.max(0, Math.min(nc - 1.001, (u - open) / (2 * Math.PI - 2 * open) * (nc - 1))), Math.max(0, Math.min(nr - 1.001, (top - CL.P[i * 3 + 1]) / (top - bot) * (nr - 1)))]; };
      for (i = 0; i < CL.n; i++) { if (rig[i] > 250) continue; var pq = PAR[i] = par(i); for (var e2 = 0; e2 < 4; e2++) { var c0 = Math.floor(pq[0]) + (e2 & 1), r0 = Math.floor(pq[1]) + (e2 >> 1), wt = (e2 & 1 ? pq[0] % 1 : 1 - pq[0] % 1) * (e2 >> 1 ? pq[1] % 1 : 1 - pq[1] % 1), id2 = r0 * nc + c0; wt *= wt; Nw[id2] += wt; for (j = 0; j < 3; j++) S[id2 * 3 + j] += wt * CL.P[i * 3 + j]; } }
      for (i = 0; i < nc * nr; i++) if (Nw[i] > 1e-6) for (j = 0; j < 3; j++) S[i * 3 + j] /= Nw[i];
      for (q = 0; q < nr; q++) for (i = 0; i < nc; i++) { var id3 = q * nc + i; if (Nw[id3] > 1e-6) continue; var an = open + i / (nc - 1) * (2 * Math.PI - 2 * open), nn = q > 0 ? id3 - nc : id3, rr2 = q > 0 ? Math.hypot(S[nn * 3], S[nn * 3 + 2] - ax) : 0.2 * k; S[id3 * 3] = Math.sin(an) * rr2; S[id3 * 3 + 1] = top - q / (nr - 1) * (top - bot); S[id3 * 3 + 2] = ax + Math.cos(an) * rr2; }
      var b0 = hosts.length, bones = B.bones.slice(0, b0), net = [];
      var stand = function () { for (i = 0; i < nc * nr; i++) { var bn = new T.Bone(); bn.name = 'afkCloak'; bn.position.set(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]); c.fo.add(bn); bn.updateMatrixWorld(true); net.push(bn); } };
      yield; yield* skinOf(CL, function (i, W, si, sw) {
        var r = rig[i] / 255, l = best(W, r > 0.98 ? 4 : r > 0.02 ? 2 : 0), n = 0, s = 0; l.forEach(function (e) { s += e[1]; }); l.forEach(function (e) { si[i * 4 + n] = e[0]; sw[i * 4 + n] = r * e[1] / (s || 1); n++; });
        if (n === 4) return; var pq = PAR[i] || par(i), cc = [0, 1, 2, 3].map(function (e) { return [(Math.floor(pq[1]) + (e >> 1)) * nc + Math.floor(pq[0]) + (e & 1), (e & 1 ? pq[0] % 1 : 1 - pq[0] % 1) * (e >> 1 ? pq[1] % 1 : 1 - pq[1] % 1)]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 4 - n), s2 = 0; cc.forEach(function (e) { s2 += e[1]; }); cc.forEach(function (e) { si[i * 4 + n] = b0 + e[0]; sw[i * 4 + n] = (1 - (l.length ? r : 0)) * e[1] / s2; n++; });
      });
      stand(); var m1 = hangs(CL); m1.bind(new T.Skeleton(bones.concat(net)), m1.matrixWorld); B.shown.cloak = set.cloak;
      if (HO) {
        yield* skinOf(HO, function (i, W, si, sw) { var t = up ? smoothstep((HO.P[i * 3 + 1] - N0.y - 0.0 * k) / (0.1 * k)) : 0, l = best(W, t > 0 ? 3 : 4), s = 0; l.forEach(function (e) { s += e[1]; }); l.forEach(function (e, n) { si[i * 4 + n] = e[0]; sw[i * 4 + n] = (1 - t) * e[1] / (s || 1); }); if (t > 0) { si[i * 4 + 3] = iH; sw[i * 4 + 3] = t; } });
        var m2 = hangs(HO); m2.bind(new T.Skeleton(bones), m2.matrixWorld); B.shown.hood = up ? 'up' : 'down';
      }
      yield;
      // what the cloth is kept off: the body's outer points, one in each 5 cm cell, each on its bone (pushed out of a ball a little under the skin)
      var seen = {}, balls = [], nA = bg.attributes.normal, inv = B.mesh.skeleton.boneInverses, bs = B.mesh.skeleton.bones, vv = new T.Vector3(), cb = 0.052 * k;
      for (i = 0; i < nb; i++) {
        var yy = Pb.getY(i); if (yy < 0.04 * k || bone[i] === iH || bone[i] === iN || (hair && hair[i]) || yy > N0.y - 0.02 * k) continue;
        var idb = Math.floor(Pb.getX(i) / cb) + ',' + Math.floor(yy / cb) + ',' + Math.floor(Pb.getZ(i) / cb); if (seen[idb]) continue; seen[idb] = 1;
        vv.set(Pb.getX(i) - nA.getX(i) * 0.02 * k, yy - nA.getY(i) * 0.02 * k, Pb.getZ(i) - nA.getZ(i) * 0.02 * k); balls.push({ b: bs[bone[i]], at: vv.clone().applyMatrix4(B.mesh.bindMatrix).applyMatrix4(inv[bone[i]]), p: new T.Vector3(), arm: /sh|el|hand/.test(hosts[bone[i]] || '') || bone[i] >= hosts.length });
      }
      var ti = c.r.torsoIn, toT = new T.Matrix4().copy(ti.matrixWorld).invert().multiply(c.fo.matrixWorld), pin = new Float32Array(nc * nr * 3); for (i = 0; i < nc * nr; i++) { vv.set(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]).applyMatrix4(toT); pin[i * 3] = vv.x; pin[i * 3 + 1] = vv.y; pin[i * 3 + 2] = vv.z; }
      B.cloak = { S: S, P: S.slice(), V: new Float32Array(nc * nr * 3), net: net, balls: balls, ti: ti, fo: c.fo, pin: pin, on: new Float32Array(nc * nr), k: k, t: null, CL: CL, HO: HO, R: 0.034 * k };
      for (i = 0; i < nc; i++) B.cloak.on[i] = 1; for (i = nc; i < 2 * nc; i++) B.cloak.on[i] = 0.35;
      B.cloak.rest = netRest(S, nc, nr);
    }
    // the long hair over the garment: what lies on the back moved back, what hangs before the shoulders forward, as sheets - on a net of 1.2 cm cells (across, up)
    // the garment's outermost depth against the hair's own under side, the difference smoothed over the net - so strands keep their places by one another
    function layHair(Pb, hair, cov, N0, k, F) {
      var c = 0.012 * k, W = 60, H = 60, n = 0, y0 = N0.y - 0.5 * k, i, j, q;
      [-1, 1].forEach(function (sg) {
        var G = new Float32Array(W * H).fill(-9), U = new Float32Array(W * H).fill(9), cell = function (x, y) { var a = Math.round((x - N0.x) / c) + W / 2, b = Math.round((y - y0) / c); return a < 0 || b < 0 || a >= W || b >= H ? -1 : b * W + a; };
        for (i = 0; i < cov.length; i += 3) { var d = (cov[i + 2] - N0.z) * sg; if (d < -0.02 * k) continue; q = cell(cov[i], cov[i + 1]); if (q >= 0) G[q] = Math.max(G[q], d); }
        var mine = []; for (i = 0; i < hair.length; i++) if (hair[i] && (Pb.getZ(i) - N0.z) * sg > 0) { q = cell(Pb.getX(i), Pb.getY(i)); if (q >= 0) { mine.push(i); U[q] = Math.min(U[q], (Pb.getZ(i) - N0.z) * sg); } }
        var S = new Float32Array(W * H), M = new Float32Array(W * H); for (q = 0; q < W * H; q++) if (G[q] > -8 && U[q] < 8) { S[q] = Math.max(0, G[q] + F.hair * k - U[q]); M[q] = 1; }
        var blur = function (a, r) { for (var t = 0; t < 2; t++) { var o = new Float32Array(W * H); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var s = 0, w = 0; for (var e = -r; e <= r; e++) { var X = t ? x : x + e, Y = t ? y + e : y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; var g = Math.exp(-e * e / (r * r * 0.5)); s += a[Y * W + X] * g; w += g; } o[y * W + x] = s / w; } a = o; } return a; };
        for (var it = 0; it < 2; it++) { var A = blur(S.map(function (v, z) { return v * M[z]; }), 3), Bm = blur(M, 3); for (q = 0; q < W * H; q++) { var v = Bm[q] > 0.02 ? A[q] / Bm[q] : 0; S[q] = M[q] ? Math.max(v, it ? 0 : S[q]) : v; if (Bm[q] > 0.02) M[q] = 1; } }
        // (hanging on from where it stands furthest out; eased in from above the collar)
        for (j = H - 2; j >= 0; j--) for (i = 0; i < W; i++) S[j * W + i] = Math.max(S[j * W + i], S[(j + 1) * W + i] - 0.3 * c);
        var D = S.slice(); for (j = 2; j < H - 2; j++) for (i = 2; i < W - 2; i++) { var mx = 0; for (var e2 = -2; e2 <= 2; e2++) for (var e3 = -2; e3 <= 2; e3++) mx = Math.max(mx, S[(j + e2) * W + i + e3]); D[j * W + i] = mx; }
        S = blur(D, 2);
        mine.forEach(function (v) { var x = (Pb.getX(v) - N0.x) / c + W / 2, y = (Pb.getY(v) - y0) / c, a = Math.floor(x), b = Math.floor(y); if (a < 0 || b < 0 || a > W - 2 || b > H - 2) return; var fx = x - a, fy = y - b, d = (S[b * W + a] * (1 - fx) + S[b * W + a + 1] * fx) * (1 - fy) + (S[(b + 1) * W + a] * (1 - fx) + S[(b + 1) * W + a + 1] * fx) * fy, e = smoothstep((N0.y + (sg > 0 ? 0.12 : 0.19) * k - Pb.getY(v)) / (0.11 * k)) * smoothstep((Pb.getZ(v) - N0.z) * sg / (0.03 * k)); if (d * e > 1e-4 * k) { Pb.setZ(v, Pb.getZ(v) + sg * d * e); n++; } });
      });
      return n;
    }
    // the body's back on a net of 3 cm cells (across, up): how far behind the neck it reaches there (its hair, head, arms and pauldrons left out)
    function bodyBack(bp, si, sw, arm, iH, hair, nb, N0, k) {
      var c = 0.03 * k, W = 24, H = 52, G = new Float32Array(W * H).fill(-9);
      for (var i = 0; i < nb; i++) {
        if (hair && hair[i]) continue; var w = 0; for (var j = 0; j < 4; j++) { var q = si.getComponent(i, j); if (arm.a[q] || q === iH || q === arm.r || q === arm.l) w += sw.getComponent(i, j); } if (w > 0.3) continue;
        var a = Math.round((bp.getX(i) - N0.x) / c) + W / 2, b = Math.round(bp.getY(i) / c), d = N0.z - bp.getZ(i); if (a < 0 || a >= W || b < 0 || b >= H || d < -0.02 * k) continue; if (d > G[b * W + a]) G[b * W + a] = d;
      }
      return { G: G, W: W, H: H, c: c };
    }
    // the loose cloth moved off the back it was made without (a Half-Orc's or a Halfling's came through it): what each cell asks for, spread to its neighbours
    // and kept on the way down, so the cloth falls straight from the shoulder blades
    function clearBack(O, rig, M, N0, k, F) {
      if (!M) return; var W = M.W, H = M.H, c = M.c, U = new Float32Array(W * H).fill(9), S = new Float32Array(W * H), i, j, q;
      for (i = 0; i < O.n; i++) { if (rig[i] > 251) continue; var d = N0.z - O.P[i * 3 + 2]; if (d < 0) continue; var a = Math.round((O.P[i * 3] - N0.x) / c) + W / 2, b = Math.round(O.P[i * 3 + 1] / c); if (a < 0 || a >= W || b < 0 || b >= H) continue; q = b * W + a; if (d < U[q]) U[q] = d; }
      for (q = 0; q < W * H; q++) if (M.G[q] > -8 && U[q] < 8) S[q] = Math.min(0.08 * k, Math.max(0, M.G[q] + 0.015 * k - U[q]));
      for (var t = 0; t < 2; t++) { var D = S.slice(); for (j = 1; j < H - 1; j++) for (i = 1; i < W - 1; i++) { var m = 0; for (var e = -1; e <= 1; e++) for (var f = -1; f <= 1; f++) m = Math.max(m, S[(j + e) * W + i + f] - (t ? 0.004 * k : 0)); D[j * W + i] = m; } S = D; }
      for (j = H - 2; j >= 0; j--) for (i = 0; i < W; i++) S[j * W + i] = Math.max(S[j * W + i], S[(j + 1) * W + i] - 0.004 * k);
      for (i = 0; i < O.n; i++) { if (rig[i] > 251) continue; var x = Math.max(0, Math.min(W - 1.01, (O.P[i * 3] - N0.x) / c + W / 2)), y = Math.max(0, Math.min(H - 1.01, O.P[i * 3 + 1] / c)), a1 = Math.floor(x), b1 = Math.floor(y), fx = x - a1, fy = y - b1, v = (S[b1 * W + a1] * (1 - fx) + S[b1 * W + a1 + 1] * fx) * (1 - fy) + (S[(b1 + 1) * W + a1] * (1 - fx) + S[(b1 + 1) * W + a1 + 1] * fx) * fy; O.P[i * 3 + 2] -= v * smoothstep((N0.z - O.P[i * 3 + 2]) / (0.05 * k) + 0.2) * smoothstep((N0.y - 0.04 * k - O.P[i * 3 + 1]) / (0.08 * k)); }   // (not under the leather: it covers the back there)
    }
    // the raised hood on this head: its opening round the face, sized by the head as a helm is, its foot left where the mantle's collar is
    function seatHood(B, c, HO, F) {
      var bb = headBox(c.d, c.mesh, c.r); if (!bb) return;
      var H = perBody(HEADW, c.key, 'headw') || [1, 0], a = new T.Vector3(), lo = new T.Vector3(1e9, 1e9, 1e9), hi = new T.Vector3(-1e9, -1e9, -1e9), pa = B.headSkin.g.attributes.position, N = c.J.neck, k = c.k, i, hair = hairOf(c.key, c.d);
      B.headSkin.w.forEach(function (e) { if (e[1] < 0.6 || (hair && hair[e[0]])) return; a.fromBufferAttribute(pa, e[0]); lo.min(a); hi.max(a); });
      var h1 = -1e9, w0 = 1e9, w1 = -1e9, z0 = 1e9, z1 = -1e9, yf = N.y + 0.12 * k; for (i = 0; i < HO.n; i++) { h1 = Math.max(h1, HO.P[i * 3 + 1]); if (HO.P[i * 3 + 1] > yf) { w0 = Math.min(w0, HO.P[i * 3]); w1 = Math.max(w1, HO.P[i * 3]); z0 = Math.min(z0, HO.P[i * 3 + 2]); z1 = Math.max(z1, HO.P[i * 3 + 2]); } }
      // (the ears and horns are drawn in under the hood: only the skull counts)
      var hw = Math.min((hi.x - lo.x) * H[0], F.skull * k * (c.real / 1.75 * 0.5 + 0.5)), fw = Math.max(0.8, Math.min(1.5, (hw + F.room * k) / (w1 - w0))) * (H[4] < 0 ? 1.12 : 1), fy = Math.max(0.6, Math.min(1.6, (hi.y + F.crown * k - N.y) / (h1 - N.y))), zh = (lo.z + hi.z) / 2 - H[1] * k, fz = Math.max(0.85, Math.min(1.5, (Math.min(hi.z - lo.z, 0.27 * k) + F.room * k) / (z1 - z0)));
      for (i = 0; i < HO.n; i++) { var y = HO.P[i * 3 + 1] - N.y, t = smoothstep((y + 0.01 * k) / (0.1 * k)); HO.P[i * 3] = HO.P[i * 3] * (1 + (fw - 1) * t); HO.P[i * 3 + 1] = N.y + y * (1 + (fy - 1) * t); HO.P[i * 3 + 2] = HO.P[i * 3 + 2] + ((HO.P[i * 3 + 2] - (z0 + z1) / 2) * (fz - 1) + (zh + F.back * k - (z0 + z1) / 2)) * t; }
      // the head inside it: ears, horns, crest and hair under the cloth (tuckHead reads it as a helm)
      var g = HO.g.clone(); g.setAttribute('position', new T.BufferAttribute(HO.P.slice(), 3)); var m = new T.Mesh(g); c.fo.add(m); m.updateMatrixWorld(true);
      var hb = c.bones[c.d.hosts.indexOf('head')]; hb.scale.setScalar(F.shrink); hb.updateMatrixWorld(true); B.headBone = hb; tuckHead(B, m, { gap: (H[4] < 0 ? 0.045 : 0.007) * k, side: H[4] < 0 ? 0.42 : 0, snout: F.snout, low: 0.45 }); c.fo.remove(m); g.dispose();
    }
    // the body file's hair (`hair`: 0 none, 1..255 how far out its layer lies): long hair and braids that lie over the clothes
    var HAIR = {}, LONG = { dwork: 1, vow: 1 };
    function hairOf(key, d) {
      if (HAIR[key] !== undefined) return HAIR[key]; if (d.hair) return (HAIR[key] = b64(d.hair, Uint8Array)); if (!perBody(LONG, key)) return (HAIR[key] = null);
      // (a body made before the mask, whose hair hangs on its shoulders: what the head bone carries behind and below the neck)
      var p = b64(d.p, Uint16Array), si = b64(d.si, Uint8Array), sw = b64(d.sw, Uint8Array), n = p.length / 3, o = new Uint8Array(n), h = d.hosts.indexOf('head'), nk = d.joints.neck, Bx = d.box;
      for (var i = 0; i < n; i++) { var w = 0; for (var j = 0; j < 4; j++) if (si[i * 4 + j] === h) w += sw[i * 4 + j]; if (w > 60 && Bx[1] + (Bx[4] - Bx[1]) * p[i * 3 + 1] / 65535 < nk[1] + 0.1 && Bx[2] + (Bx[5] - Bx[2]) * p[i * 3 + 2] / 65535 < nk[2] - 0.03) o[i] = 128; }
      o.guess = true; return (HAIR[key] = o);
    }
    function netRest(S, nc, nr) {
      var L = [], add = function (a, b, s) { L.push([a, b, Math.hypot(S[a * 3] - S[b * 3], S[a * 3 + 1] - S[b * 3 + 1], S[a * 3 + 2] - S[b * 3 + 2]), s]); };
      for (var r = 0; r < nr; r++) for (var c = 0; c < nc; c++) { var i = r * nc + c; if (r + 1 < nr) add(i, i + nc, 1); if (c + 1 < nc) add(i, i + 1, 0.8); if (r + 1 < nr && c + 1 < nc) { add(i, i + nc + 1, 0.3); add(i + 1, i + nc, 0.3); } if (r + 2 < nr) add(i, i + 2 * nc, 0.25); if (c + 2 < nc) add(i, i + 2, 0.2); }
      return L;
    }
    // the quiver lies over the cloak: the net's points under it are held to the back (a strap would)
    // the cloth under the quiver: held there, and lying against its near side (rq: the tube's radius), not where it hung before
    function pinUnder(B, node, hx, y1, rq) {
      var C = B.cloak; if (!C) return; var M = new T.Matrix4().copy(node.matrixWorld).invert().multiply(C.fo.matrixWorld), Mi = M.clone().invert(), toT = new T.Matrix4().copy(C.ti.matrixWorld).invert().multiply(C.fo.matrixWorld);
      C.quiver = { node: node, rq: rq, y0: -0.06 * y1, y1: y1 * 1.3, M: new T.Matrix4(), Mi: new T.Matrix4() };
      for (var i = CLK.nc; i < C.on.length; i++) {
        V1.set(C.S[i * 3], C.S[i * 3 + 1], C.S[i * 3 + 2]).applyMatrix4(M); if (!(Math.abs(V1.x) < hx && V1.y > -0.1 * y1 && V1.y < y1 * 1.05)) continue;
        var w = smoothstep(1.6 - 1.6 * Math.abs(V1.x) / hx); C.on[i] = Math.max(C.on[i], 0.9 * w); var z1 = rq * 1.04; if (V1.z < z1) V1.z += (z1 - V1.z) * w;
        V1.applyMatrix4(Mi).applyMatrix4(toT); C.pin[i * 3] = V1.x; C.pin[i * 3 + 1] = V1.y; C.pin[i * 3 + 2] = V1.z;
      }
    }
    // the quiver's strap: over the right shoulder, across the chest and round the left hip, from inside the tube back into it. Its two edges each lie as a taut band does, on the outline
    // (the convex hull) of what is under them - the body and the cloak cut from the right shoulder to the left flank, the ends led over to the quiver behind - so it
    // never hangs in the air; skinned to the body under it
    function strapOn(B, c, name, tier, qm, a0, b0) {
      var d = gdata(name); if (!d) return; var k = c.k, hosts = c.d.hosts, g0 = B.headSkin.g, pos = B.mesh.geometry.attributes.position, bsi = g0.attributes.skinIndex, bsw = g0.attributes.skinWeight, hair = hairOf(c.key, c.d), nH = hosts.length, i, j, q;
      var M = new T.Matrix4().copy(c.fo.matrixWorld).invert().multiply(qm.matrixWorld), A = new T.Vector3().fromArray(a0).applyMatrix4(M), E = new T.Vector3().fromArray(b0).applyMatrix4(M), N0 = c.J.neck, O = new T.Vector3(N0.x + (c.J.shR.x - N0.x) * 0.6, N0.y, N0.z), W0 = new T.Vector3(N0.x + (c.J.shL.x - N0.x) * 0.95, c.J.hips.y + 0.1 * k, N0.z), U = O.clone().sub(W0).normalize(), F = new T.Vector3(0, 0, 1), N = new T.Vector3().crossVectors(U, F);
      A.sub(O); E.sub(O); var qa = [A.dot(U), A.dot(F)], qe = [E.dot(U), E.dot(F)], na = A.dot(N), ne = E.dot(N);
      var iT = hosts.indexOf('torsoIn'), iHp = hosts.indexOf('hips'), skip = {}; hosts.forEach(function (h, i) { if (/^(el|hand|head)/.test(h)) skip[i] = 1; });
      var w2 = d.w / 2 * k, near = [], cut = [[], []], xs = Math.abs(c.J.shL.x - c.J.neck.x) * 0.92, v = new T.Vector3(), put = function () { var n = v.dot(N), y = v.dot(F), u = v.dot(U); if ((qa[0] - qe[0]) * (y - qe[1]) - (qa[1] - qe[1]) * (u - qe[0]) < 0.004 * k * Math.hypot(qa[0] - qe[0], qa[1] - qe[1])) return false;   // (only what lies before the quiver)
        var hit = false; for (var e = 0; e < 2; e++) if (Math.abs(n - (e ? w2 : -w2)) < 0.013 * k) { cut[e].push([u, y]); hit = true; } return hit; };
      for (i = 0; i < pos.count; i++) { if (hair && hair[i]) continue; var bw = 0, bj = 0; for (j = 0; j < 4; j++) if (bsw.getComponent(i, j) > bw) { bw = bsw.getComponent(i, j); bj = bsi.getComponent(i, j); } if (skip[bj]) continue; v.fromBufferAttribute(pos, i).sub(O); if (/^sh/.test(hosts[bj] || '') && Math.abs(v.x + O.x - N0.x) > xs) continue; if (put()) near.push(i); }
      if (B.cloak) { var P = B.cloak.CL.P; for (i = 0; i < B.cloak.CL.n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (v.y > c.J.neck.y - 0.3 * k && Math.abs(v.x - c.J.neck.x) > xs) continue; v.sub(O); put(); } }
      if (near.length < 20) return; var ns = 72;
      // one edge: the hull's front from the quiver's mouth to its foot, its corners rounded, `ns` even steps
      var edge = function (pts) {
        pts = pts.concat([qa, qe]).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var half = function (P) { var h = []; P.forEach(function (p) { while (h.length > 1) { var a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) h.pop(); else break; } h.push(p); }); h.pop(); return h; };
        var H = half(pts).concat(half(pts.slice().reverse())), ia = H.indexOf(qa), L = []; for (var i = 0; i < H.length; i++) { var p = H[(ia + i) % H.length]; L.push(p); if (p === qe) break; } if (L.length < 4) { L = [qa]; for (i = 1; i < H.length; i++) { p = H[(ia - i + H.length) % H.length]; L.push(p); if (p === qe) break; } }
        for (var t = 0; t < 3; t++) { var o = [L[0]]; for (i = 0; i + 1 < L.length; i++) { var a = L[i], b = L[i + 1], ds = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(0.25, 0.02 * k / (ds || 1)); o.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], [b[0] - (b[0] - a[0]) * f, b[1] - (b[1] - a[1]) * f]); } o.push(L[L.length - 1]); L = o; }
        var S = [0]; for (i = 1; i < L.length; i++) S.push(S[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); var R = [], q = 0, all = S[S.length - 1]; for (i = 0; i < ns; i++) { var s = all * i / (ns - 1); while (q < S.length - 2 && S[q + 1] < s) q++; var f2 = (s - S[q]) / ((S[q + 1] - S[q]) || 1); R.push([L[q][0] + (L[q + 1][0] - L[q][0]) * f2, L[q][1] + (L[q + 1][1] - L[q][1]) * f2]); } R.all = all; return R;
      };
      var e0 = edge(cut[0]), e1 = edge(cut[1]), all = (e0.all + e1.all) / 2, th = 0.0045 * k, pa = new Float32Array(ns * 24), uv = new Float32Array(ns * 16), si = new Uint16Array(ns * 32), sw = new Float32Array(ns * 32), ix = [], WS = [], off = function (i) { var d = all * i / (ns - 1) / (0.26 * k), d2 = all * (ns - 1 - i) / (ns - 1) / (0.26 * k); return na * (1 - smoothstep(d)) + ne * (1 - smoothstep(d2)); }, at = function (e, i, s) { return v.copy(O).addScaledVector(U, e[i][0]).addScaledVector(F, e[i][1]).addScaledVector(N, s * w2 + off(i)).clone(); };
      for (i = 0; i < ns; i++) {
        var l = at(e0, i, -1), r = at(e1, i, 1), i0 = Math.max(0, i - 1), i1 = Math.min(ns - 1, i + 1), t = at(e0, i1, 0).add(at(e1, i1, 0)).sub(at(e0, i0, 0)).sub(at(e1, i0, 0)).normalize(), x = r.clone().sub(l).normalize(), o = new T.Vector3().crossVectors(x, t).normalize(), mid = l.clone().add(r).multiplyScalar(0.5); if (o.dot(v.copy(mid).sub(O).addScaledVector(U, -(qa[0] + qe[0]) / 2)) < 0) o.negate();
        x.multiplyScalar(w2); var c4 = [mid.clone().sub(x).addScaledVector(o, th * 1.3), mid.clone().add(x).addScaledVector(o, th * 1.3), mid.clone().sub(x).addScaledVector(o, th * 0.2), mid.clone().add(x).addScaledVector(o, th * 0.2)];
        // (outer face 0 1, sides 2 3 and 4 5, inner face 6 7)
        [0, 1, 0, 2, 1, 3, 2, 3].forEach(function (q, n) { var b = i * 8 + n; pa[b * 3] = c4[q].x; pa[b * 3 + 1] = c4[q].y; pa[b * 3 + 2] = c4[q].z; uv[b * 2] = [0, 1, 0.02, 0.06, 0.98, 0.94, 0.3, 0.7][n]; uv[b * 2 + 1] = all * i / (ns - 1) / (d.tile * k); });
        var W = new Float32Array(nH), nb = []; near.forEach(function (z) { var dd = v.fromBufferAttribute(pos, z).distanceToSquared(mid); if (nb.length < 6 || dd < nb[5][0]) { nb.push([dd, z]); nb.sort(function (a, b) { return a[0] - b[0]; }); if (nb.length > 6) nb.pop(); } }); nb.forEach(function (z) { var f = 1 / (z[0] + 4e-4 * k * k); for (j = 0; j < 4; j++) { var h = bsi.getComponent(z[1], j), nm = hosts[h] || ''; h = h >= nH || /^(hip|knee|ankle)/.test(nm) ? iHp : skip[h] || nm === 'neck' ? iT : h; W[h] += f * bsw.getComponent(z[1], j); } });
        var sum = 0; for (j = 0; j < nH; j++) sum += W[j]; var et = smoothstep(Math.min(i, ns - 1 - i) / (ns - 1) * all / (0.12 * k)); for (j = 0; j < nH; j++) W[j] = W[j] / (sum || 1) * et; W[iT] += 1 - et; WS.push(W);
      }
      for (i = 0; i < ns; i++) { var Wm = new Float32Array(nH), cn = 0; for (q = -5; q <= 5; q++) if (WS[i + q]) { cn++; for (j = 0; j < nH; j++) Wm[j] += WS[i + q][j]; } var top4 = Array.from(Wm).map(function (w, h) { return [w / cn, h]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 4), s4 = top4.reduce(function (a, b) { return a + b[0]; }, 0); for (q = 0; q < 8; q++) for (j = 0; j < 4; j++) { si[(i * 8 + q) * 4 + j] = top4[j][1]; sw[(i * 8 + q) * 4 + j] = top4[j][0] / s4; } if (i) { q = i * 8; [[0, 1], [2, 3], [4, 5], [6, 7]].forEach(function (f) { ix.push(q - 8 + f[0], q - 8 + f[1], q + f[0], q + f[0], q - 8 + f[1], q + f[1]); }); } }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pa, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setIndex(ix); g.computeVertexNormals();
      var mt = material('gear_' + name, d, tier, { noTint: true, side: T.DoubleSide, unit: 1 / k }); [mt.map, mt.normalMap].concat(mt.userData.texs || []).forEach(function (t) { if (t) t.wrapT = T.RepeatWrapping; }); if (!mt.userData.fin) mt.roughness = 0.65;
      var m = new T.SkinnedMesh(g, mt); m.name = 'afkGear:' + name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.afkOwn = true; c.fo.add(m); m.updateMatrixWorld(true); m.bind(new T.Skeleton(B.bones.slice(0, nH), B.mesh.skeleton.boneInverses.slice(0, nH)), m.matrixWorld); B.gear.push(m); B.mats.push(mt); B.shown.strap = name;
      // (the cloth under it held down)
      if (B.cloak) for (i = CLK.nc; i < B.cloak.on.length; i++) { var dm = 1e9; for (q = 0; q < ns; q++) dm = Math.min(dm, Math.hypot(B.cloak.S[i * 3] - pa[q * 24], B.cloak.S[i * 3 + 1] - pa[q * 24 + 1], B.cloak.S[i * 3 + 2] - pa[q * 24 + 2])); B.cloak.on[i] = Math.max(B.cloak.on[i], 0.8 * smoothstep(1.5 - dm / (0.06 * k))); }
    }
    // the wool's inside: what little light comes through and round it (turned from every lamp it lay black): never darker than six tenths of its own colour
    function inside(m) {
      var was = m.onBeforeCompile, ck = m.customProgramCacheKey();
      m.onBeforeCompile = function (sh, r) { was.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.6);\n#include <opaque_fragment>'); };
      m.customProgramCacheKey = function () { return 'afkbody-inside' + (m.userData.fin ? ck : ''); };
    }
    var KM = new T.Matrix4(), KV = new T.Vector3(), KX2 = new T.Vector3(), KY = new T.Vector3(), KZ = new T.Vector3(), KB = new T.Matrix4(), KR = new T.Matrix4();
    function frameOf(P, i, nc, nr, out) {
      var c = i % nc, r = (i - c) / nc, a = c > 0 ? i - 1 : i, b = c < nc - 1 ? i + 1 : i, u = r > 0 ? i - nc : i, d = r < nr - 1 ? i + nc : i;
      KX2.set(P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]); KY.set(P[u * 3] - P[d * 3], P[u * 3 + 1] - P[d * 3 + 1], P[u * 3 + 2] - P[d * 3 + 2]).normalize(); KX2.addScaledVector(KY, -KX2.dot(KY)).normalize(); KZ.crossVectors(KX2, KY); return out.makeBasis(KX2, KY, KZ);
    }
    function swingCloak(B, dt, t, st) {
      var C = B.cloak; if (!C) return; var nc = CLK.nc, nr = CLK.nr, n = nc * nr, P = C.P, V = C.V, i, j, k = C.k, G = -9.8 * k, sub = 3;
      C.fo.updateWorldMatrix(true, true); KM.copy(C.fo.matrixWorld).invert(); KR.multiplyMatrices(KM, C.ti.matrixWorld);
      var tg = C.tg || (C.tg = new Float32Array(n * 3)), was = C.was || (C.was = null);
      for (i = 0; i < n; i++) { KV.set(C.pin[i * 3], C.pin[i * 3 + 1], C.pin[i * 3 + 2]).applyMatrix4(KR); tg[i * 3] = KV.x; tg[i * 3 + 1] = KV.y; tg[i * 3 + 2] = KV.z; }
      // (further down it hangs from its top row whatever way the body leans: drawn after the lean, the hem stood out behind her)
      if (!DOWN[st]) for (i = nc; i < n; i++) { var c1 = i % nc, m1 = smoothstep((i - c1) / nc / (nr - 1) * 1.4) * (1 - C.on[i]); for (j = 0; j < 3; j++) tg[i * 3 + j] += (tg[c1 * 3 + j] + C.S[i * 3 + j] - C.S[c1 * 3 + j] - tg[i * 3 + j]) * m1; }
      var qv = C.quiver || null; if (qv) { qv.node.updateWorldMatrix(true, false); qv.M.copy(qv.node.matrixWorld).invert().multiply(C.fo.matrixWorld); qv.Mi.copy(qv.M).invert(); }
      if (!C.started) { C.started = true; P.set(tg); V.fill(0); }
      if (dt > 0) {
        dt = Math.min(dt, 0.05) / sub; C.balls.forEach(function (b) { b.p.copy(b.at).applyMatrix4(b.b.matrixWorld).applyMatrix4(KM); });
        KX2.setFromMatrixColumn(KR, 2).normalize(); var bx = -KX2.x, by = -KX2.y, bz = -KX2.z, down = DOWN[st];   // (the torso's back)
        var Q = C.Q || (C.Q = new Float32Array(n * 3)), damp = Math.exp(-4.5 * dt), wind = 0.5 * k * Math.sin(t * 1.3) + 0.3 * k * Math.sin(t * 2.9 + 1), R = C.R;
        for (var s = 0; s < sub; s++) {
          Q.set(P);
          for (i = 0; i < n; i++) { if (C.on[i] >= 1) { for (j = 0; j < 3; j++) P[i * 3 + j] = tg[i * 3 + j]; continue; } V[i * 3 + 1] += G * dt; V[i * 3] += wind * 0.4 * dt; V[i * 3 + 2] -= Math.abs(wind) * 0.3 * dt; if (!down) { V[i * 3] += (tg[i * 3] - P[i * 3]) * 26 * dt; V[i * 3 + 2] += (tg[i * 3 + 2] - P[i * 3 + 2]) * 10 * dt; } for (j = 0; j < 3; j++) { P[i * 3 + j] += V[i * 3 + j] * dt * damp; if (C.on[i]) P[i * 3 + j] += (tg[i * 3 + j] - P[i * 3 + j]) * C.on[i]; } }
          for (var it = 0; it < 5; it++) {
            for (var l = 0; l < C.rest.length; l++) { var e = C.rest[l], a = e[0] * 3, b = e[1] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, wa = C.on[e[0]] >= 0.85 ? 0 : 1, wb = C.on[e[1]] >= 0.85 ? 0 : 1; if (!(wa + wb)) continue; var f = (L - e[2]) / L * (L < e[2] ? e[3] * 0.4 : e[3]) / (wa + wb); if (wa) { P[a] += dx * f; P[a + 1] += dy * f; P[a + 2] += dz * f; } if (wb) { P[b] -= dx * f; P[b + 1] -= dy * f; P[b + 2] -= dz * f; } }
            if (it % 2 === 0) for (i = nc; i < n; i++) {
              if (C.on[i] >= 0.85) continue; var x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
              for (var q = 0; q < C.balls.length; q++) { var bl = C.balls[q], ex = x - bl.p.x, ey = y - bl.p.y, ez = z - bl.p.z, r2 = ex * ex + ey * ey + ez * ez; if (r2 >= R * R) continue; var rl = Math.sqrt(r2) || 1e-6; ex /= rl; ey /= rl; ez /= rl; if (!down) { var bk = ex * bx + ey * by + ez * bz; if (bk < 0.35) { ex += bx * (0.35 - bk); ey += by * (0.35 - bk); ez += bz * (0.35 - bk); var nl = Math.hypot(ex, ey, ez); ex /= nl; ey /= nl; ez /= nl; } } x = bl.p.x + ex * R; y = bl.p.y + ey * R; z = bl.p.z + ez * R; }
              // (the quiver lies on it: no fold ever slips round over the tube)
              if (qv) { KV.set(x, y, z).applyMatrix4(qv.M); var wq = qv.rq * 1.5 - Math.abs(KV.x); if (wq > 0 && KV.y > qv.y0 && KV.y < qv.y1) { var zn = qv.rq * Math.min(1, wq / (0.5 * qv.rq)); if (KV.z < zn) { KV.z = zn; KV.applyMatrix4(qv.Mi); x = KV.x; y = KV.y; z = KV.z; } } }
              // (never further from where it would hang than its height down the cloth allows: a net thrown about in one frame rolled up into a ball)
              if (!down) { var tx = x - tg[i * 3], ty = y - tg[i * 3 + 1], tz = z - tg[i * 3 + 2], tl = Math.sqrt(tx * tx + ty * ty + tz * tz), far = (0.05 + 0.055 * Math.floor(i / nc)) * k; if (tl > far) { far /= tl; x = tg[i * 3] + tx * far; y = tg[i * 3 + 1] + ty * far; z = tg[i * 3 + 2] + tz * far; } }
              if (y < 0.012 * k) y = 0.012 * k; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
            }
          }
          for (i = 0; i < n * 3; i++) V[i] = Math.max(-6 * k, Math.min(6 * k, (P[i] - Q[i]) / dt));
        }
      } else for (i = 0; i < n; i++) if (C.on[i] >= 0.85) for (j = 0; j < 3; j++) P[i * 3 + j] = tg[i * 3 + j];
      if (!C.R0) { C.R0 = []; for (i = 0; i < n; i++) C.R0.push(frameOf(C.S, i, nc, nr, new T.Matrix4()).clone().transpose()); }
      for (i = 0; i < n; i++) { var bn = C.net[i]; bn.position.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); frameOf(P, i, nc, nr, KB).multiply(C.R0[i]); bn.quaternion.setFromRotationMatrix(KB); }
    }
    function freeOwn(B) {
      // (each skeleton's bone texture: one was left on the GPU at every new bind - after a death, a change of look)
      fallFree(B); if (B.mesh.skeleton) B.mesh.skeleton.dispose(); B.gear.forEach(function (m) { if (m.isSkinnedMesh && m.skeleton) m.skeleton.dispose(); });
      if (B.ownGeo) { B.ownGeo.dispose(); B.ownGeo = null; }
      if (B.skirt) { B.skirt.geo.dispose(); B.skirt.b.forEach(function (b) { if (b.parent) b.parent.remove(b); }); B.skirt = null; }
    }
    function drop(B) {
      if (!B) return;
      if (B.mesh.parent) B.mesh.parent.remove(B.mesh);
      B.gear.forEach(function (m) { if (m.parent) m.parent.remove(m); if (m.isSkinnedMesh || m.userData.afkOwnGeo) m.geometry.dispose(); });
      B.mats.forEach(free);
      B.bones.concat(B.twist ? B.twist.bones : [], B.capeBones || [], B.cloak ? B.cloak.net : []).forEach(function (b) { if (b.parent) b.parent.remove(b); });
      if (B.e && B.e.holder) B.e.holder.traverse(function (m) { fallEnd(m); if (m.userData.afkHid) { m.layers.set(0); m.userData.afkHid = false; } if (m.userData.afkUnseen) { m.visible = true; m.userData.afkUnseen = false; } });
      if (B.tomeWas) { B.tomeWas.r.tome = B.tomeWas.tome; B.tomeWas = null; }
      if (B.headBoxOf) { delete B.headBoxOf.afkHeadBox; delete B.headBoxOf.afkTuck; delete B.headBoxOf.afkAnkleY; delete B.headBoxOf.afkHands; delete B.headBoxOf.afkApron; delete B.headBoxOf.afkHeadPts; delete B.headBoxOf.afkFist; B.headBoxOf = null; }
      freeOwn(B); if (B.bowOn) window.AFKFightBow.clear(B);
      if (B.bow && B.bow.at) B.bow.bw.piv.position.copy(B.bow.at);
      if (B.twoWas) { var tr = B.twoWas.r; tr.twoHand = B.twoWas.twoHand; tr.grip2 = B.twoWas.grip2; tr.swing = B.twoWas.swing; tr.g2 = null; tr.g2arm = null; B.twoWas = null; }
    }
    function norm(o) {
      if (typeof o === 'number' || o == null) { var t = o || 2; return { chest: t, head: t, weapon: t, offhand: t, helm: false, cape: false }; }
      var n = { chest: o.chest || 2, head: o.head || 2, weapon: o.weapon || 2, offhand: o.offhand || 2, helm: !!o.helm, cape: !!o.cape, headOn: o.headOn !== false };
      if (o.set !== undefined) n.set = o.set;
      if (o.rest) n.rest = true;
      return n;
    }
    function set(fig, key, o) { if (!fig) return; fig.bodyKey = key || null; fig.bodyOpt = norm(o); fig.missN = 0; if (key) want(key, fig.bodyOpt.set); sweep(); }
    // a file of a shape turned out not to be there: the nearest shape's in its place (a set's piece by its own kind)
    function mend(fig) {
      fig.missN = MISSN; var k = realKey(fig.bodyKey), s = fig.bodyOpt && fig.bodyOpt.set, d = s && OWNER[names(s)[0]] && design(OWNER[names(s)[0]]), n = null;
      if (d) names(s).forEach(function (nm) {
        if (!MISS[nm]) return; if (!n) { n = { fit: {} }; for (var a in s) if (a !== 'fit') n[a] = s[a]; for (a in s.fit) n.fit[a] = s.fit[a]; }
        for (var p in s) if (s[p] === nm) { var own = d.shapes.filter(function (q) { return q.set[p] === nm; })[0], q2 = own && nearest(d, own, function (e) { return e.set[p] && !MISS[e.set[p]]; }); if (q2) { n[p] = q2.set[p]; if (q2.set.fit && q2.set.fit[p]) n.fit[p] = q2.set.fit[p]; else delete n.fit[p]; } else delete n[p]; }
      });
      if (n) { var id = names(n).join(), o = {}; n = SETS[id] || (SETS[id] = n); for (var b in fig.bodyOpt) o[b] = fig.bodyOpt[b]; o.set = n; fig.bodyOpt = o; }
      fig.bodyKey = k; if (k) want(k, n || s);
    }
    function loaded(key, set) {
      if (!data(key)) return false;
      var ns = names(set === undefined ? setOf(key) : set);
      for (var i = 0; i < ns.length; i++) { gdata(ns[i]); if (!gearDone(ns[i])) return false; }
      return true;
    }
    function update(fig, dt, noPose) {
      if (!fig || fig.dead) return;
      if (fig.bodyKey && MISSN && fig.missN !== MISSN) mend(fig);
      sweep();
      var B = fig.afkBody, want_ = fig.bodyKey, E = fig.h.e, opt = fig.bodyOpt || norm(2);
      if (B && (B.key !== want_ || B.sig !== sig(want_, opt) || B.e !== E)) {
        if (B.e === E) drop(B);
        else { if (B.mesh.parent) B.mesh.parent.remove(B.mesh); B.gear.forEach(function (m) { if (m.parent) m.parent.remove(m); }); B.mats.forEach(free); freeOwn(B); }
        B = fig.afkBody = null;
      }
      if (!B && want_ && fig.ready && E && E.rig && loaded(want_, opt.set)) {
        // (fig.slice, scene3d: a figure still out of sight gets its body a step a frame, 5-35 ms each and not 100-180 in one; the caller leaves
        // its pose alone meanwhile - `making`. What is wanted has changed since: the old one is finished first, and taken off next time)
        var mk = fig.making, sg = sig(want_, opt);
        try {
          if (!fig.slice || mk && (mk.sig !== sg || mk.e !== E)) B = whole1(mk ? mk.it : attach(fig, want_, opt));
          else { if (!mk) mk = fig.making = { it: attach(fig, want_, opt), sig: sg, e: E }; var t0 = performance.now(), st; do st = mk.it.next(); while (!st.done && performance.now() - t0 < 4); if (!st.done) return; B = st.value; }
          fig.afkBody = B;
        } catch (e) { console.warn('AFKBody: ' + (e && e.stack || e)); fig.bodyKey = null; B = null; }
        fig.making = null; if (B) settle();
      }
      if (B) {
        downHid(B, !!DOWN[fig.h.state], dt || 0);
        if (!noPose) stance(fig, B, dt);
        var FB = window.AFKFightBow; if (B.bowOn && !noPose) FB.clear(B);
        if (!noPose && fig.fight && window.AFKFight) window.AFKFight.pose(fig, B, dt, FAPI);   // (a class's own guard and blows: fight3d.js)
        if (!noPose && fig.stride) fig.stride.pose(fig, dt, true);   // (walking in a place: walk3d.js; the cloth and the hands after it)
        if (B.bow && FB && !noPose) B.hookK = FB.hook(fig, B, dt);   // (an archer's: the string and the arrow on the hands as posed, fight_bow3d.js)
        if (!B.hands.some(function (H) { return H && H.work; })) poseHands(B, fig.h.state, noPose ? null : dt);
        if (B.bow && FB && !noPose) FB.strung(fig, B, dt);
        if (B.bow) { bowFlex(B, (B.bow.bw.piv.userData.drawK) || 0); }   // (not from ready(): DC3D has not posed again in between)
        // the hurt: a short warm tint over the colours (the plate and skin keep their light and shade; DC3D's own flash is a
        // white-out on its toon figures, and a glow lit the whole steel body red)
        var fl = Math.min(1, fig.h.flash || 0), f2 = fl * fl;
        for (var i = 0; i < B.mats.length; i++) {
          var mt = B.mats[i];
          mt.color.setRGB(1 + 0.3 * f2, 1 - 0.1 * f2, 1 - 0.2 * f2);
          if (mt.emissive) mt.emissive.setRGB(f2 * 0.035, f2 * 0.01, f2 * 0.003);
          if (mt.userData.fin) window.AFKFinish.beat(mt, fig.h.t || 0);
        }
        var vis = fig.h.state !== 'gone';
        B.mesh.visible = vis; B.gear.forEach(function (m) { m.visible = vis; });
        if (B.cape) { var t = fig.h.t || 0; swing(B, dt != null ? dt : (B.cape.t == null ? 0 : t - B.cape.t)); B.cape.t = t; capeFlat(B, B.down); }
        if (B.skirt) { var t3 = fig.h.t || 0; swingSkirt(B, dt != null ? dt : (B.skirt.t == null ? 0 : t3 - B.skirt.t), t3, fig.h.state); B.skirt.t = t3; }
        if (B.cloak) { var t4 = fig.h.t || 0; swingCloak(B, dt != null ? dt : (B.cloak.t == null ? 0 : t4 - B.cloak.t), t4, fig.h.state); B.cloak.t = t4; }
        if (B.flat) { fig.h.object3D.getWorldPosition(V3); layFlat(B, V3.y, !!DOWN[fig.h.state]); }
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
        var A = arms[a], p = a === B.wArm ? P.w : opt.rest && P.shield && B.shown.shield ? P.shield : opt.rest && P.bare && !B.shown.book ? P.bare : P.o, s = A.s || (a ? 1 : -1); if (!p) continue;
        if (p.sh) turn(fo, A.sh, p.sh, s, w);
        if (p.el) A.el.rotation.x = Math.min(0, A.el.rotation.x + p.el * w);
        if (p.hand) turn(fo, A.hand, p.hand, s, w);
      }
      if (P && P.hold && B.haft && w >= 0.002) guard(fo, B, arms[0], P.hold, w);
      if (C && C.book && cw >= 0.002) {
        var L = arms[1], b3 = joints3(L); fistAt(fo, L, C.book.at, RT);
        place(fo, B, L, RT, null, C.book.pole); mix3(L, b3, cw);
      }
      if (two && (st === 'attack' || w > 0.002)) clearBelly(fo, B, arms);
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
      var E = A.sh.worldToLocal(A.el.getWorldPosition(new T.Vector3())), Wr = A.el.worldToLocal(A.hand.getWorldPosition(new T.Vector3())), gy = B.e.rig.afkGripY, H = B.hands[k];
      return (L[k] = { E: E, W: Wr, fist: H ? (H.hold || H.neutral).c.clone() : B.lump && B.lump[k] ? B.lump[k].clone() : new T.Vector3(0, gy ? gy[k] : -0.04, 0), len: E.length() + Wr.length() });
    }
    // a point given from the shoulder in arm lengths (the figure's own frame), world
    function fistAt(fo, A, at, out) {
      fo.getWorldQuaternion(RQ); A.sh.getWorldPosition(RA); A.el.getWorldPosition(RB); A.hand.getWorldPosition(RC);
      return out.set(at[0], at[1], at[2]).multiplyScalar(RA.distanceTo(RB) + RB.distanceTo(RC)).applyQuaternion(RQ).add(RA);
    }
    // two bones and a hand to a point, worked out in the shoulder's own frame (no matrices touched until it is set): the fist to the world point,
    // the elbow toward `pole` (the figure's frame), handQ(forearm's world turn, out) -> the hand's world turn (null: straight on)
    var SO = { Pq: new T.Quaternion(), Pi: new T.Quaternion(), Fq: new T.Quaternion(), S: new T.Vector3(), sc: 1, sh: new T.Quaternion(), ph: 0, e: new T.Quaternion(), q: new T.Quaternion(), err: 0 };
    function armFrame(fo, A) {
      var P = A.sh.parent; P.updateWorldMatrix(true, false); P.matrixWorld.decompose(RA, SO.Pq, RB); SO.sc = RB.x; SO.Pi.copy(SO.Pq).invert(); SO.S.copy(A.sh.position).applyMatrix4(P.matrixWorld); fo.getWorldQuaternion(SO.Fq);
    }
    var KX = new T.Quaternion(), KQ = new T.Quaternion();
    function solveArm(L, tgt, handQ, pole, most9) {
      var fl = L.fist, sc = SO.sc, ph = 0, sh = SO.sh, i, it, first = true;
      var hx = function (a) { var c = Math.cos(a), s = Math.sin(a); return RB.set(L.E.x + L.W.x, L.E.y + L.W.y * c - L.W.z * s, L.E.z + L.W.y * s + L.W.z * c); };
      RD.set(pole[0], pole[1], pole[2]).applyQuaternion(SO.Fq).applyQuaternion(SO.Pi); var px = RD.x, py = RD.y, pz = RD.z;
      SO.e.copy(SO.e0);
      for (it = 0; it < most9; it++) {
        // (the hand hangs on the forearm and the forearm on the hand: after a few rounds each goes half way, or a folded arm hunts to and fro)
        KQ.copy(SO.q); if (handQ) handQ(SO.e, SO.q); else SO.q.copy(SO.e); if (it > 2) SO.q.slerp(KQ, 0.5);
        RC.copy(fl).multiplyScalar(sc).applyQuaternion(SO.q); RA.copy(tgt).sub(RC).sub(SO.S).applyQuaternion(SO.Pi).divideScalar(sc);   // (the wrist, from the shoulder)
        if (it) { hx(ph).applyQuaternion(sh); SO.err = RB.sub(RA).length() * sc; if (SO.err < 0.0008) break; }
        var d = RA.length(), lo = -2.7, hi = 0;
        if (hx(0).length() <= d) lo = 0; else if (hx(-2.7).length() >= d) hi = -2.7; else for (i = 0; i < 16; i++) { var m = (lo + hi) / 2; if (hx(m).length() > d) hi = m; else lo = m; }
        ph = (lo + hi) / 2; RA.normalize(); sh.setFromUnitVectors(hx(ph).normalize(), RA);
        // (the elbow swung about the line to the wrist toward the pole)
        RC.copy(L.E).applyQuaternion(sh); RC.addScaledVector(RA, -RC.dot(RA)); RD.set(px, py, pz); RD.addScaledVector(RA, -RD.dot(RA));
        if (RC.lengthSq() > 1e-8 && RD.lengthSq() > 1e-8) { RC.normalize(); RD.normalize(); sh.premultiply(KX.setFromAxisAngle(RA, Math.atan2(RB.crossVectors(RC, RD).dot(RA), RC.dot(RD)))); }
        SO.e.copy(SO.Pq).multiply(sh).multiply(KX.set(Math.sin(ph / 2), 0, 0, Math.cos(ph / 2)));
      }
      if (handQ) handQ(SO.e, SO.q); else SO.q.copy(SO.e);
      RC.copy(fl).multiplyScalar(sc).applyQuaternion(SO.q); hx(ph).applyQuaternion(sh).applyQuaternion(SO.Pq).multiplyScalar(sc).add(SO.S).add(RC); SO.ph = ph;
      return (SO.err = RB.distanceTo(tgt));
    }
    function setArm(A) { A.sh.quaternion.copy(SO.sh); A.el.rotation.set(SO.ph, 0, 0); A.hand.quaternion.copy(SO.e).invert().multiply(SO.q); A.sh.updateMatrixWorld(true); }
    function place(fo, B, A, fistW, handQ, pole) {
      armFrame(fo, A); SO.e0 = SO.e0 || new T.Quaternion(); SO.e0.copy(SO.Pq).multiply(A.sh.quaternion).multiply(A.el.quaternion);
      var err = solveArm(limb(B, A), fistW.clone(), handQ, pole, 16); setArm(A); return err;
    }
    var FAPI = { place: place, limb: limb };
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
      if (!B.hands[0] && !(B.lump && B.lump[0])) { place(fo, B, A, RT, function (e, q) { return wrist(e, q.copy(tw), 1.35); }, H.pole || [-0.8, -1, -0.3]); mix3(A, b3, w); return; }
      // (the haft's way first, straight on from the forearm; then the edge, as far round the haft as the wrist allows: how far is settled once)
      var way = y.clone().applyQuaternion(RQ), hy = new T.Vector3(0, 1, 0).applyQuaternion(rel.clone().invert()), at = RT.clone(), v = new T.Vector3(), q1 = new T.Quaternion(), bent = 0;
      var aimed = function (f) { return function (e, q) {
        q1.setFromUnitVectors(v.copy(hy).applyQuaternion(e), way).multiply(e);   // (the haft along its way)
        var q2 = tw.clone().multiply(q1.clone().invert()); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); q.slerpQuaternions(HT.set(0, 0, 0, 1), q2, f).multiply(q1);
        q1.copy(q); wristed(e, q); bent = q1.angleTo(q); return q;
      }; }, pole = H.pole || [-0.8, -1, -0.3];
      if (B.edge == null) for (B.edge = 1; B.edge > 0.01; B.edge -= 0.2) { var off = place(fo, B, A, at, aimed(B.edge), pole); if (bent < 0.06 && off < 0.01) break; }
      B.edge = Math.max(0, B.edge); B.edgeErr = [place(fo, B, A, at, aimed(B.edge), pole), bent]; mix3(A, b3, w);
    }
    // a two-handed blow ends with the fists low before the belt: where this body is deeper there than DC3D's figure (a Dwarf's or a Half-Orc's
    // belly) the weapon arm is reached out until both fists and the haft down to its butt are before the cloth. The body's own front: its
    // furthest points on a grid as bound, each carried by the bone that holds it
    var BF = [0, 1, 2, 3, 4, 5, 6].map(function () { return new T.Vector3(); }), BM = new T.Matrix4(), BP = new T.Vector3(), BQ = new T.Quaternion();
    function bellyOf(B) {
      if (B.belly) return B.belly;
      var g = B.mesh.geometry, pa = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, H = B.e.dcH || 0.86, bones = B.mesh.skeleton.bones, C = {}, i, j;
      var arm = bones.map(function (b) { return /afkBody:(sh|el|hand|head|neck)/.test(b.name); }), inv = B.mesh.skeleton.boneInverses, v = new T.Vector3();
      for (i = 0; i < pa.count; i++) {
        var y = pa.getY(i); if (y < 0.22 * H || y > 0.8 * H || Math.abs(pa.getX(i)) > 0.24 * H) continue;
        var a = 0, bw = 0, bi = 0; for (j = 0; j < 4; j++) { var w = sw.getComponent(i, j), q = si.getComponent(i, j); if (arm[q]) a += w; if (w > bw) { bw = w; bi = q; } } if (a > 0.25) continue;
        var k = Math.round(pa.getX(i) / (0.025 * H)) + ',' + Math.round(y / (0.025 * H)); if (!C[k] || pa.getZ(i) > C[k][1]) C[k] = [i, pa.getZ(i), bi];
      }
      return (B.belly = Object.keys(C).map(function (k) { var e = C[k]; return { b: bones[e[2]], at: v.fromBufferAttribute(pa, e[0]).clone().applyMatrix4(B.mesh.bindMatrix).applyMatrix4(inv[e[2]]), p: new T.Vector3() }; }));
    }
    function clearBelly(fo, B, arms, again) {
      var F = bellyOf(B), H = B.e.dcH || 0.86, h = B.haft, A = arms[0], node = h.node; BM.copy(fo.matrixWorld).invert(); fo.updateWorldMatrix(true, true);
      F.forEach(function (e) { e.p.copy(e.at).applyMatrix4(e.b.matrixWorld).applyMatrix4(BM); });
      var sc = H, need = 0, ys = [h.fist, h.y, (h.y + h.butt) / 2, h.butt, (h.fist + h.y) / 2, h.fist + (h.head - h.fist) * 0.18, h.fist + (h.head - h.fist) * 0.34];
      ys.forEach(function (y, i) {
        node.localToWorld(BF[i].set(h.x, y, h.z)).applyMatrix4(BM); var mz = -1e9, R = (i < 2 ? 0.045 : 0.03) * sc;
        F.forEach(function (e) { if (Math.abs(e.p.x - BF[i].x) < R && Math.abs(e.p.y - BF[i].y) < R && e.p.z > mz) mz = e.p.z; });
        if (mz > -1e8) need = Math.max(need, mz + (i < 2 ? 0.035 : 0.04) * sc - BF[i].z);
      });
      B.pushed = need; if (!(need > 1e-4)) return;
      need = Math.min(need, 0.16 * sc);
      A.sh.getWorldPosition(BP); fo.worldToLocal(BP); var el = fo.worldToLocal(A.el.getWorldPosition(new T.Vector3())).sub(BP).toArray(), at = B.hands[0] && B.hands[0].hold ? B.hands[0].hold.c : limb(B, A).fist;
      A.hand.getWorldQuaternion(BQ); BP.copy(at); A.hand.localToWorld(BP).applyMatrix4(BM); BP.z += need; BP.applyMatrix4(fo.matrixWorld);
      place(fo, B, A, BP, function (e, q) { return q.copy(BQ); }, el);
      if (!again && need > 0.02 * sc) clearBelly(fo, B, arms, true);   // (further out it is before another part of the body)
    }
    // the off hand of a two-handed weapon closed on the haft below the right, the fist turned to it; drawn up the haft when it is out of
    // the arm's reach (every clip but the fall: DC3D's own reach is for its own weapon's grip)
    function offHand(fo, B, arms) {
      var A = arms[1], node = B.haft.node, k = 0, ax = new T.Vector3(), way = new T.Vector3(), q0 = new T.Quaternion();
      node.updateWorldMatrix(true, false); A.sh.updateWorldMatrix(true, true);
      var top = B.haft.y + (B.haft.fist - B.haft.y) * 0.7, H = B.e.dcH || 0.86;
      // the haft's way in the right hand's frame, mirrored: the way it runs through the left fist
      arms[0].hand.getWorldQuaternion(q0).invert(); node.getWorldQuaternion(RQ); way.set(0, 1, 0).applyQuaternion(RQ); ax.copy(way).applyQuaternion(q0); ax.x = -ax.x; if (B.hands[1]) ax.copy(B.hands[1].a).multiplyScalar(B.hands[1].a.dot(ax) < 0 ? -1 : 1);
      var turned = function (e, q) { if (B.hands[1]) return aimHand(e, q, ax, way); RC.copy(ax).applyQuaternion(e); q.setFromUnitVectors(RC, way).multiply(e); return wrist(e, q, 1.2); };
      for (k = 0; k <= 6; k++) {
        node.localToWorld(RT.set(B.haft.x, B.haft.y + (top - B.haft.y) * k / 6, B.haft.z));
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
    function pics(m) { return [m.map, m.normalMap, m.roughnessMap].concat(m.userData.texs || []).filter(Boolean); }
    function whole(fig) {
      if (!fig || fig.dead || !fig.bodyKey) return true;
      var B = fig.afkBody; if (!B) { var s = ST['hero_' + fig.bodyKey]; return (s === 'none' || s === 'bad') && fig.missN === MISSN; }
      return B.key === fig.bodyKey && B.mats.every(function (m) { return pics(m).every(function (t) { return !t.userData.nm || t.userData.ok; }); });
    }
    // the pictures this figure's body and gear draw with (scene3d sends them to the card one a frame before a new look is shown)
    function pictures(fig) { var o = []; if (fig && fig.afkBody) fig.afkBody.mats.forEach(function (m) { pics(m).forEach(function (t) { if (o.indexOf(t) < 0) o.push(t); }); }); return o; }
    // (tests: the art files in use, by how many materials, and those waiting to be given back)
    function mem() { var u = {}; for (var n in USE) if (USE[n]) u[n] = USE[n]; return { use: u, idle: Object.keys(IDLE) }; }
    function detach(fig) { if (fig && fig.making) { try { fig.afkBody = whole1(fig.making.it); } catch (e) { /* half made */ } fig.making = null; } if (fig && fig.afkBody) { drop(fig.afkBody); fig.afkBody = null; } }
    function info(fig) { return fig && fig.afkBody ? fig.afkBody.key : 'dc3d'; }
    function gearInfo(fig) {
      var B = fig && fig.afkBody; if (!B) return null;
      return { helm: B.shown.helm || null, cape: B.shown.cape || null, weapon: B.shown.weapon || null, shield: B.shown.shield || null, offhand: B.shown.offhand || null, bow: B.shown.bow || null, arrow: B.shown.arrow || null, cloak: B.shown.cloak || null, hood: B.shown.hood || null, quiver: B.shown.quiver || null, strap: B.shown.strap || null, book: B.shown.book || null, censer: B.shown.censer || null,
        tiers: B.gear.concat([B.mesh]).reduce(function (o, m) { if (m.material && m.material.userData.finTier) o[m.name.replace(/^afk(Gear|Body):/, '')] = m.material.userData.finTier; return o; }, {}),
        capeAngles: B.cape ? [B.cape.a[0], B.cape.a[1], B.cape.s[0]] : null, attach: B.n,
        skirt: B.skirt ? B.skirt.a.slice() : null, tucked: B.tucked || 0, offHand: B.haft ? B.offErr : null,
        belly: B.pushed || 0,
        hands: B.hands.map(function (H) { if (!H) return null; var W = H.want, P = W && W.pose; return { read: H.M.mitt ? 'one' : 'five', holds: !!W, gap: P && P.gap ? P.gap.map(function (g) { return +(g / H.M.k).toFixed(4); }) : null, pen: P && P.gap ? +(Math.max(P.pen, P.penT) / H.M.k).toFixed(4) : null, off: H.off == null ? null : +H.off.toFixed(2) }; }) };
    }
    function status(key) { return ST['hero_' + key] || null; }
    return { want: want, set: set, update: update, ready: ready, whole: whole, pictures: pictures, mem: mem, detach: detach, info: info, gearInfo: gearInfo, status: status, lamp: lamp, ember: ember, arrow: arrow };
  }

  window.AFKBody = { create: create, BODIES: BODIES, FIT: FIT, pick: pick, gearSet: gearSet, design: design, shapeAt: shapeAt, showTier: showTier, headgear: headgear, headOn: headOn, METAL_TINT: METAL_TINT };
})();
