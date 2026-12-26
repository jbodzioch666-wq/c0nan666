/* ==========================================================================
 * DEPTHCRAWL AFK - work3d.js  (the hero at work: tools in hand, work clothes, work poses; THREE and DC3D only, no rules)
 * ==========================================================================
 * One classic script, one global: AFKWork. scene3d.js makes one driver and calls it each frame; nothing here reads the rules.
 *
 *   AFKWork.create({ T, D3, metal, ore, onChange }) -> driver
 *     .look(fightLook, spec, trade, tier)  the work look: the fight look with the helm, shield, cape and class weapon put away,
 *                                           the trade's work clothes where the worn pieces don't fit (worn legs, boots and fitting
 *                                           chests and gloves stay), the tool's DC3D weapon basis in hand until its art file exists
 *     .cycle(dur)                           a gather / craft action began (its stroke clock: the last stroke lands as it ends)
 *     .place(trade, station, rot, size?) -> {x, z, rot}  where the hero stands so the tool meets the rock, tree, anvil, table, water
 *                            (size: a short hero's against a man's, sizeOf: it stands nearer; lift: on a chest that high)
 *     .update(fig, dt, on, ctx, spec, hooks) pose the figure (after its DC3D update), hold the tool, hooks.impact(trade, tip, last)
 *     .detach(fig)                          take our pieces off a figure before it is dropped
 *     .info(fig, ctx, spec)
 *
 * The figure: DC3D's people rig (handle.e.rig): hips (position.y = height), torso, head, arms [right, left] {sh, el, hand},
 * legs [right, left] {hip, knee, ankle}, the weapon group under the right hand. It faces +Z, its right hand on -X; the hero's frame
 * is world units (0.86 high, shoulders at 0.656, hips 0.417). DC3D poses every joint in update(); we override after it: the body
 * keys (drop, lean, twists) are set, the legs solved (damped least squares on hip x/z and knee) to keep the feet planted, the right
 * arm to bring the tool's working end to the key's point, the left to the handle, its own point or its own tool. A trade's motion is
 * keyframes per stroke (seconds around the impact, or phases of a loop), eased, blended with DC3D's own pose in and out.
 * A trade with a `clip` (woodcutting: 'chop'; mining, smithing, woodworking, fishing, cooking and alchemy: clips of several strokes, takeKit) takes its body, feet and grip path from a recorded motion instead (motion3d.js, see
 * clipPose below); its keys stay as the old motion, for comparing (AFKMotion.off) and until the clip's file has come.
 *
 * Tools and clothing art: afk/art/<name>.js sets (window.AFKArt = window.AFKArt || {})[name] = {box, p, n, c, i, i32?, grip, len}
 * (the packed format of afk/models; metres, handle along +Y, grip at the origin, working end +Y, striking face +Z; clothing: an
 * apron's origin the waist's front centre, a hat's where it sits on the head's top). Loaded by script injection on demand (file://
 * works); a missing file is fine: the tool is then the DC3D weapon basis that fits (the runestone DC3D's crystal), no hat or apron.
 * ========================================================================== */
(function () {
  'use strict';
  var WPM = 0.86 / 1.75;            // world units per metre (the hero is 0.86 high, a man 1.75 m)
  var GRIP_R = [0.026, -0.04, 0.03], GRIP_L = [-0.026, -0.04, 0.03];   // the fist's centre in the hand joint's frame (DC3D's weapon pivot)

  // the tools: real length (m), where they meet the work ('face' the striking face, 'end' the tip, 'pan' a pan's middle, 'mid' a
  // blade's middle), hold: a handle not along +Y through the art's origin (its middle and its way toward the head), free: it lies as the fist does (a needle), slim: [x, z, from, to] the handle drawn thinner by those
  // shares below `from`, the art's own from `to` (the model's hafts are up to 11 cm through: no hand closes on that; tongs: their reins closer), thumb: -1 the thumb toward the butt (a pestle held down), the DC3D basis standing in until the art exists, two: where the second hand holds the handle (m from the grip)
  var TOOLS = {
    pickaxe: { m: 0.9, c: 'face', fb: 'War Pick', two: -0.16, slim: [0.52, 0.5, 0.6, 0.68] }, woodaxe: { m: 0.9, c: 'face', fb: 'Battleaxe', two: -0.16, slim: [0.5, 0.5, 0.5, 0.61] },
    sickle: { m: 0.45, c: 'mid', fb: 'Sickle' }, skinknife: { m: 0.25, c: 'end', fb: 'Dagger' },
    // (the fishing rod: 2.2 m, the right hand on the cord grip, the left on the reel above it; bend: its shaft bows under the line)
    fishrod: { m: 2.2, c: 'end', fb: 'Spear', two: 0.17, bend: true, wood: true, slim: [0.62, 0.62, 0.08, 0.14] },
    smithhammer: { m: 0.4, c: 'face', lean: 0.25, fist: 2.45, fb: 'Light Hammer', slim: [0.66, 0.64, 0.13, 0.18] }, tongs: { m: 0.5, c: 'end', slim: [1, 0.5, 0.28, 0.42] }, saw: { m: 0.65, c: 'mid', fb: 'Dagger', hold: { at: [0, -0.034, 0.052], dir: [0, 0.55, -0.83] } },
    mallet: { m: 0.35, c: 'face', fb: 'Club' }, chisel: { m: 0.25, c: 'end', fb: 'Dagger' }, awl: { m: 0.15, c: 'end', fb: 'Dagger' },
    headknife: { m: 0.16, c: 'end', fb: 'Dagger' }, shears: { m: 0.25, c: 'end', fb: 'Dagger' }, needle: { m: 0.1, c: 'end', fb: 'Dagger', free: true },
    pestle: { m: 0.2, c: 'end', fb: 'Club', thumb: -1 }, mortar: { m: 0.15, c: 'end' }, ladle: { m: 0.4, c: 'end', fb: 'Club', thumb: -1 },
    fryingpan: { m: 0.5, c: 'pan' }, runestone: { m: 0.12, c: 'mid', fb: 'crystal', glow: 0xa070ff }, jewelhammer: { m: 0.22, c: 'face', fb: 'Light Hammer' },
    loupe: { m: 0.08, c: 'end' }
  };
  // the gathering tools of the rules (state.tools) by trade
  var GATHER_TOOL = { mining: 'pick', woodcutting: 'axe', herbalism: 'sickle', fishing: 'harpoon', skinning: 'knife' };   // (the rules' fishing rod keeps the id 'harpoon')

  // the work clothes: the chest's family and colour when the worn chest doesn't fit (keep: the worn chest's families that do),
  // gloves (worn hide gloves stay, else plain ones), a hat and an apron (art); no helm, shield, cape or class weapon
  // (DC3D's hide at its plainest step is a belted jerkin, at 4 with a fur collar; its cloth a long robe, at 3 with stitched runes)
  var CLOTHES = {
    mining:         { fam: 'hide', dt: 0, col: '#6a5238', leg: '#3a3028', keep: ['hide'], gloves: '#4a3626', hat: 'cap_miner' },
    woodcutting:    { fam: 'hide', dt: 4, col: '#5a4430', leg: '#3a3428', keep: ['hide'], gloves: '#5a4028' },
    herbalism:      { fam: 'hide', dt: 0, col: '#6a6444', leg: '#4a4232', keep: ['hide', 'cloth'], hat: 'hat_brim' },
    fishing:        { fam: 'hide', dt: 0, col: '#4e4e46', leg: '#363632', keep: ['hide', 'cloth'], hat: 'hat_brim' },
    skinning:       { fam: 'hide', dt: 2, col: '#5a4028', leg: '#33291f', keep: ['hide'], gloves: '#3a2a1e', apron: 'apron_smith' },
    smithing:       { fam: 'hide', dt: 0, col: '#4e3c2a', leg: '#2e2a26', keep: ['hide'], gloves: '#3e2c1e', apron: 'apron_smith' },
    woodworking:    { fam: 'hide', dt: 0, col: '#7a6448', leg: '#3e3428', keep: ['hide', 'cloth'], apron: 'apron_smith' },
    leatherworking: { fam: 'hide', dt: 1, col: '#5e4430', leg: '#33291f', keep: ['hide'], apron: 'apron_smith' },
    tailoring:      { fam: 'cloth', dt: 1, col: '#4a4a5a', leg: '#2e2e36', keep: ['cloth', 'hide'] },
    alchemy:        { fam: 'cloth', dt: 1, col: '#3e4a3a', leg: '#2a2e26', keep: ['cloth', 'hide'], apron: 'apron_cloth' },
    cooking:        { fam: 'hide', dt: 0, col: '#a89878', leg: '#4a4238', keep: ['cloth', 'hide'], apron: 'apron_cloth' },
    enchanting:     { fam: 'cloth', dt: 3, col: '#3a2c4a', leg: '#221a2c', keep: ['cloth'], hat: 'hood_cloth' },
    jewelcrafting:  { fam: 'cloth', dt: 1, col: '#38384a', leg: '#26262e', keep: ['cloth', 'hide'] }
  };

  // ---- the motions. Keys (hero frame, +z forward, +x the hero's left): d hips drop, ln lean (torso x), tw torso twist (+ turns left),
  // hy hips twist, hx head nod, f feet [lx, lz, rx, rz]; the main tool: p its working end's point (or g the grip's), v the handle's
  // direction (grip to head), a the roll axis (the striking face = v x a); the left hand: l its point ('eye': by the eye), the handle
  // (two-handed tools), or lp + lv + la for a tool of its own. Unset values come from the trade's base.
  // step: a short hero stands on a chest here (the benches, the anvil and the brazier are made for men: its face was behind the table top and
  // what stands on it), as high as brings the work to where it is on a man (up: and higher, where a man's own reach is high already: a pan held level with the shoulder folds the arm, a saw's handle comes up to the chin); low: the contact may be as low as the hero is (a rock face)
  // lh: a bare left hand's work - 'flat' the palm down on the piece, 'rod' closed on stems (else at ease)
  // kind 'strike': track [[seconds from the impact, key, ease]], n strokes a cycle; kind 'loop': track [[phase 0..1, key]], n loops.
  // clipAt: what the base says otherwise while the trade's recorded clip plays (v, a the handle and its roll axis at the contact, l and lh the left hand; way: the line a loop's fist runs along, else the handle's own); the contact p is always the keys'; back: the seconds the arm takes back to the ready stance when an action is cut short in the middle of a long stroke (0.12 without it)
  var FEET = [0.085, 0.05, -0.085, -0.07], KNEEL = [0.1, 0.2, -0.09, -0.24];
  var TRADES = {
    // (bite: the pick's point stays in the rock where it struck and comes out the way it went in, see biteIn; hold, out: seconds it is held, seconds until it is free)
    mining: { clip: 'pick', tool: 'pickaxe', low: true, kind: 'strike', n: 2, at: 'H', bite: { hold: 0.1, out: 0.24, deep: 0.028 },
      base: { f: [0.1, 0.1, -0.1, -0.1], a: [-1, 0, 0] },
      keys: {
        R: { d: 0.04, ln: 0.18, g: [-0.05, 0.42, 0.22], v: [0, 0.3, 0.95] },
        W: { d: 0.0, ln: -0.12, tw: 0.08, hx: -0.1, g: [-0.04, 0.88, -0.02], v: [0, 0.3, -0.95] },
        S: { d: 0.03, ln: 0.12, g: [-0.04, 0.78, 0.2], v: [0, 0.55, 0.83] },
        H: { d: 0.09, ln: 0.48, hx: 0.25, p: [-0.03, 0.3, 0.6], v: [0, -0.1, 1] },
        K: { d: 0.08, ln: 0.42, hx: 0.2, g: [-0.04, 0.42, 0.2], v: [0, 0.15, 0.99] }
      },
      track: [[-1.0, 'R'], [-0.46, 'W', 'io'], [-0.13, 'S', 'in'], [0, 'H', 'in'], [0.13, 'K', 'out'], [0.6, 'R', 'io']] },
    // clip: a recorded motion (motion3d.js, afk/art/motion/<clip>.js) drives the body, the feet and the grip's path while it is there;
    // the keys below are then only the old chop (AFKMotion.off, window.__afkOldChop or ?oldchop bring it back to compare)
    woodcutting: { tool: 'woodaxe', kind: 'strike', n: 2, at: 'H', rot: 1.15, tree: { x: 1.05, z: -0.15, r: 0.16 }, clip: 'chop',
      // a forehand chop: the axe back over the right shoulder, down and across into the trunk at the belt, the bit biting from the right
      base: { f: [0.1, 0.1, -0.11, -0.1], a: [0, -1, 0] },
      keys: {
        R: { d: 0.04, ln: 0.12, g: [-0.08, 0.44, 0.2], v: [0.15, -0.45, 0.88] },
        W: { d: 0.02, ln: 0.0, tw: -0.6, hy: -0.25, g: [-0.17, 0.74, 0.02], v: [-0.25, 0.62, -0.74] },
        S: { d: 0.05, ln: 0.12, tw: -0.3, hy: -0.12, g: [-0.15, 0.6, 0.16], v: [-0.62, 0.12, 0.78] },
        H: { d: 0.07, ln: 0.22, tw: 0.12, hy: 0.06, hx: 0.08, p: [0.06, 0.47, 0.5], v: [0.38, -0.1, 0.92] },
        K: { d: 0.06, ln: 0.18, tw: 0.06, hy: 0.03, g: [-0.06, 0.5, 0.16], v: [0.3, 0.0, 0.95] }
      },
      track: [[-1.0, 'R'], [-0.5, 'W', 'io'], [-0.14, 'S', 'in'], [0, 'H', 'in'], [0.14, 'K', 'out'], [0.62, 'R', 'io']] },
    herbalism: { clip: 'reap', contact: 'H', tool: 'sickle', lh: 'rod', pole: [1, 0.7, 0.3], kind: 'strike', n: 2, at: null,
      base: { d: 0.2, ln: 0.5, hx: 0.3, f: KNEEL, a: [0, -1, 0] },
      keys: {
        R: { g: [-0.12, 0.25, 0.28], v: [0.35, 0.45, 0.82], l: [0.08, 0.18, 0.34] },
        W: { tw: -0.15, g: [-0.15, 0.23, 0.33], v: [0.45, 0.3, 0.84], l: [0.07, 0.17, 0.35] },
        H: { tw: 0.12, p: [0.02, 0.15, 0.3], v: [0.82, 0.25, 0.5], l: [0.07, 0.17, 0.33] },
        K: { tw: 0.1, g: [-0.04, 0.24, 0.22], v: [0.6, 0.5, 0.6], l: [0.14, 0.3, 0.2] },
        // (beside the recorded clip only the left hand's places are read: the stems held over the cut, laid aside, the next taken)
        CR: { l: [0.12, 0.245, 0.29] }, CW: { l: [0.105, 0.27, 0.3] }, CH: { l: [0.105, 0.25, 0.305] }, CK: { l: [0.185, 0.225, 0.285] }
      },
      track: [[-1.1, 'R'], [-0.45, 'W', 'io'], [0, 'H', 'in'], [0.35, 'K', 'out'], [0.9, 'R', 'io']], ctrack: [[-1.1, 'CR'], [-0.5, 'CW', 'io'], [0.06, 'CH', 'io'], [0.45, 'CK', 'io'], [0.9, 'CR', 'io']] },
    // fishing with a rod from the bank: the rod back over the right shoulder, flicked forward, the line and float fly out and land
    // on the water; a wait with small twitches while the float bobs; the bite, a strike upward (the impact: the catch, a splash at
    // the float), the reel wound and the float back at the tip. bd: the rod's bend (m at the tip; + bows toward the line)
    fishing: { clip: 'rod', tool: 'fishrod', kind: 'strike', n: 1, at: 'S', fish: { cast: -1.74, land: -1.28, reel: 0.08, home: 0.62 },
      base: { f: [0.1, 0.12, -0.09, -0.08], a: [-1, 0, 0] },
      keys: {
        C: { d: 0.02, ln: -0.06, tw: -0.3, hy: -0.1, hx: -0.12, g: [-0.11, 0.74, 0.0], v: [0.12, 0.72, -0.68], bd: 0.1 },
        F: { d: 0.04, ln: 0.14, tw: 0.04, hx: 0.05, g: [-0.08, 0.64, 0.22], v: [0.03, 0.62, 0.78], bd: -0.26 },
        L: { d: 0.05, ln: 0.2, tw: 0.06, hx: 0.12, g: [-0.07, 0.52, 0.24], v: [0.02, 0.22, 0.97], bd: 0.04 },
        W: { d: 0.04, ln: 0.12, tw: 0.02, hx: 0.16, g: [-0.07, 0.5, 0.2], v: [0.02, 0.4, 0.92], bd: 0.07 },
        S: { d: 0.0, ln: -0.08, tw: -0.06, hx: 0.06, g: [-0.07, 0.68, 0.13], v: [0.02, 0.94, 0.34], bd: 0.55 },
        Q: { d: 0.02, ln: 0.0, tw: -0.04, hx: 0.1, g: [-0.07, 0.6, 0.17], v: [0.02, 0.76, 0.65], bd: 0.32 }
      },
      track: [[-2.0, 'C'], [-1.74, 'F', 'in'], [-1.56, 'L', 'out'], [-1.1, 'W', 'io'], [-0.1, 'W'], [0, 'S', 'in'], [0.3, 'Q', 'out'], [0.62, 'Q'], [0.9, 'C', 'io']] },
    skinning: { tool: 'skinknife', lh: 'flat', hide: true, elbow: [-0.8, -1, -0.3], kind: 'strike', n: 3, at: 'H',
      base: { d: 0.2, ln: 0.55, hx: 0.3, f: KNEEL, a: [-1, 0, 0] },
      keys: {
        R: { g: [-0.08, 0.25, 0.28], v: [0.3, -0.45, 0.84], l: [0.09, 0.255, 0.34] },
        W: { g: [-0.1, 0.27, 0.34], v: [0.3, -0.5, 0.8], l: [0.09, 0.265, 0.35] },
        H: { p: [0.0, 0.15, 0.38], v: [0.4, -0.6, 0.7], l: [0.09, 0.265, 0.33] },
        K: { g: [-0.05, 0.23, 0.25], v: [0.35, -0.5, 0.79], l: [0.1, 0.275, 0.31] }
      },
      track: [[-0.5, 'R'], [-0.2, 'W', 'io'], [0, 'H', 'in'], [0.14, 'K', 'out'], [0.42, 'R', 'io']] },
    smithing: { clip: 'hammer', tool: 'smithhammer', off: 'tongs', step: true, kind: 'strike', n: 2, at: 'H',
      base: { f: FEET, a: [-1, 0, 0], lp: [-0.04, 0.45, 0.4], lv: [-0.5, -0.15, 0.85], la: [0, -1, 0] },
      keys: {
        R: { d: 0.03, ln: 0.22, g: [-0.15, 0.55, 0.2], v: [0, 0.55, 0.83] },
        W: { d: 0.0, ln: 0.0, tw: -0.12, hx: 0.1, g: [-0.17, 0.88, 0.0], v: [0, 0.45, -0.89] },
        S: { d: 0.02, ln: 0.15, g: [-0.15, 0.74, 0.22], v: [0, 0.6, 0.8] },
        H: { d: 0.06, ln: 0.36, hx: 0.25, p: [-0.06, 0.445, 0.4], v: [0.3, 0.22, 0.93] },
        K: { d: 0.05, ln: 0.32, hx: 0.22, g: [-0.15, 0.56, 0.22], v: [0, 0.4, 0.92] }
      },
      track: [[-1.0, 'R'], [-0.48, 'W', 'io'], [-0.12, 'S', 'in'], [0, 'H', 'in'], [0.13, 'K', 'out'], [0.6, 'R', 'io']] },
    woodworking: { clip: 'saw', tool: 'saw', lh: 'flat', step: true, up: 0.12, kind: 'loop', n: 4, at: 0, stock: { on: 0.336, top: 0.42, deep: 0.1, z: 0.035, right: 0.09, left: 0.42, kerf: 0.03 },
      base: { d: 0.04, ln: 0.42, hx: 0.3, f: FEET, a: [-1, 0, 0], v: [0, -0.45, 0.89], l: [0.11, 0.423, 0.3] },
      keys: { A: { p: [-0.08, 0.455, 0.3] }, B: { p: [-0.08, 0.41, 0.42], ln: 0.48 } },
      track: [[0, 'A'], [0.5, 'B'], [1, 'A']] },
    leatherworking: { clip: 'slice', clipAt: { way: [0.3, 0, 0.95], v: [0.25, -0.15, 0.95], l: [0.14, 0.345, 0.25] }, tool: 'headknife', lh: 'flat', step: true, kind: 'loop', n: 2, at: 0,
      base: { d: 0.04, ln: 0.45, hx: 0.3, f: FEET, a: [-1, 0, 0], v: [0, -0.7, 0.7], l: [0.11, 0.345, 0.3] },
      keys: { A: { p: [-0.04, 0.37, 0.22] }, B: { p: [-0.04, 0.365, 0.34], ln: 0.52 }, C: { p: [-0.05, 0.42, 0.3], ln: 0.5 } },
      track: [[0, 'A'], [0.55, 'B'], [0.75, 'C'], [1, 'A']] },
    tailoring: { clip: 'sew', back: 0.6, clipAt: { v: [0.75, -0.5, 0.45], a: [0, 1, 0] }, tool: 'needle', lh: 'flat', step: true, kind: 'loop', n: 2, at: 0,
      base: { d: 0.02, ln: 0.32, hx: 0.3, f: FEET, a: [-1, 0, 0], l: [0.07, 0.385, 0.3] },
      keys: {
        A: { p: [-0.02, 0.41, 0.3], v: [0, -0.6, 0.8] },
        B: { g: [-0.1, 0.55, 0.24], v: [-0.3, 0.4, 0.86] },
        C: { g: [-0.26, 0.7, 0.1], v: [-0.6, 0.6, 0.5], tw: -0.12 },
        D: { g: [-0.09, 0.5, 0.26], v: [0, -0.3, 0.95] }
      },
      track: [[0, 'A'], [0.3, 'B'], [0.55, 'C'], [0.8, 'D'], [1, 'A']] },
    alchemy: { clip: 'pestle', stir: { key: 'S', at: [0, 0.035, 0], pole: [1, -0.6, -0.2] }, tool: 'pestle', off: 'mortar', step: true, kind: 'loop', n: 3, at: 0,
      base: { d: 0.03, ln: 0.35, hx: 0.3, f: FEET, a: [-1, 0, 0], v: [0.15, -0.95, 0.25], l: [0.05, 0.44, 0.31], lp: [0.03, 0.4, 0.3], lv: [0, 1, 0], la: [1, 0, 0] },
      keys: { A: { p: [0.05, 0.43, 0.3] }, B: { p: [0.03, 0.43, 0.32] }, C: { p: [0.01, 0.43, 0.3] }, D: { p: [0.03, 0.43, 0.28] },
        S: { p: [0.04, 0.445, 0.3], v: [0.1, -0.98, 0.18], lp: [0.04, 0.445, 0.3] } },   // (the recorded motion's: the mortar in the left hand, its foot by the board)
      track: [[0, 'A'], [0.25, 'B'], [0.5, 'C'], [0.75, 'D'], [1, 'A']] },
    cooking: { clip: 'ladle', stir: { key: 'S', at: [0.03, 0.3, -0.045], pole: [0.6, -1, -0.2] }, tool: 'ladle', off: 'fryingpan', kind: 'loop', n: 2, at: 0, step: true, up: 0.22,
      base: { d: 0.02, ln: 0.25, hx: 0.3, f: FEET, a: [-1, 0, 0], v: [0.25, -0.75, 0.6], l: [0.06, 0.58, 0.3], lv: [-0.3, 0.05, 0.95], la: [1, 0, 0.3] },
      keys: {
        A: { p: [0.06, 0.62, 0.38], lp: [0.02, 0.6, 0.38] }, B: { p: [0.03, 0.62, 0.41], lp: [0.02, 0.6, 0.38] },
        C: { p: [0.0, 0.62, 0.38], lp: [0.02, 0.6, 0.38] }, D: { p: [0.03, 0.62, 0.35], lp: [0.02, 0.6, 0.38] },
        F: { p: [0.06, 0.68, 0.36], lp: [0.02, 0.66, 0.37], lv: [-0.3, 0.3, 0.9], l: [0.06, 0.64, 0.3] },
        S: { p: [0.05, 0.62, 0.38], v: [0.2, -0.62, 0.76], lp: [0.04, 0.6, 0.354], lv: [-0.9, -0.2, 0.38], la: [0, 1, 0], l: [0.2, 0.63, 0.25] }   // (the recorded motion's: the pan level on the coals, held by its handle)
      },
      track: [[0, 'F'], [0.12, 'A'], [0.35, 'B'], [0.6, 'C'], [0.82, 'D'], [1, 'F']] },
    enchanting: { tool: 'runestone', kind: 'loop', n: 1, at: 0,
      base: { d: 0.0, ln: 0.08, hx: -0.05, f: FEET, a: [-1, 0, 0], v: [0, 1, 0.1] },
      keys: {
        A: { g: [-0.03, 0.8, 0.3], l: [0.07, 0.8, 0.28], hx: -0.2, ln: -0.02 },
        B: { g: [-0.12, 0.66, 0.32], l: [-0.02, 0.66, 0.3] },
        C: { g: [-0.03, 0.55, 0.33], l: [0.07, 0.55, 0.31], ln: 0.12 },
        D: { g: [0.05, 0.66, 0.32], l: [0.15, 0.66, 0.3] }
      },
      track: [[0, 'A'], [0.25, 'B'], [0.5, 'C'], [0.75, 'D'], [1, 'A']] },
    jewelcrafting: { clip: 'tap', clipAt: { l: [0.085, 0.362, 0.31], lh: 'hold' }, tool: 'jewelhammer', off: 'loupe', step: true, kind: 'strike', n: 6, at: 'H',
      base: { d: 0.04, ln: 0.55, hx: 0.35, f: FEET, a: [-1, 0, 0], l: 'eye', lv: [0.3, 0.2, 0.9], la: [0, -1, 0] },
      keys: {
        R: { g: [-0.1, 0.5, 0.16], v: [0.2, 0.5, 0.84] },
        H: { p: [-0.03, 0.375, 0.3], v: [0.2, 0.05, 1] },
        K: { g: [-0.09, 0.47, 0.16], v: [0.2, 0.35, 0.92] }
      },
      track: [[-0.28, 'R'], [0, 'H', 'in'], [0.08, 'K', 'out'], [0.22, 'R', 'io']] }
  };
  // where each trade's work is met (world; the places' own pieces in scenery3d.js): the point the key 'at' lands on
  var STATION = {
    fishing: { x: 1.6, z: -3.9 },          // where the float lands (the Mire's open water past the reeds); the hero stands on the bank
    smithing: { x: 0.72, z: 0.16 },        // the anvil's face
    woodworking: { x: 0.62, z: 0.1 },      // the trestle bench's near edge (so near that the hero stands before the bench, not in it)
    leatherworking: { x: 0.54, z: 0.3 },
    tailoring: { x: 0.6, z: 0.1 },
    alchemy: { x: 0.67, z: -0.04 },
    cooking: { x: 0.78, z: 0.12 },         // the ladle over the brazier
    enchanting: { x: 0.62, z: -0.06 },     // the stone held up before the shrine
    jewelcrafting: { x: 0.72, z: 0.08 }
  };
  var FISH_STAND = { x: 0.95, z: -1.5 }, WATER_Y = -0.07;   // the bank, short of the reeds and the mist on the water; the Mire's water

  function ease(u, e) {
    if (e === 'in') return Math.pow(u, 2.2);
    if (e === 'out') return 1 - Math.pow(1 - u, 2.2);
    return u * u * (3 - 2 * u);
  }
  function lerpA(a, b, u) { if (!a) return b; if (!b) return a; var o = []; for (var i = 0; i < a.length; i++) o.push(a[i] + (b[i] - a[i]) * u); return o; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  // small motions that are no trade (a place's: the house's hero reading, counting ...), in the same terms; their maker adds them
  var MOTIONS = {};
  function motion(t) { return TRADES[t] || MOTIONS[t]; }
  function create(o) {
    var T = o.T, D3 = o.D3, METAL = o.metal || [], ORE = o.ore || [];
    var onChange = o.onChange || function () {};
    var V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3(), Q1 = new T.Quaternion(), Q2 = new T.Quaternion(), M1 = new T.Matrix4();

    // ---------------------------------------------------------------- art files
    var ART_ST = {}, GEO = {}, MATS = {};
    function artData(name) {
      var A = window.AFKArt;
      if (A && A[name]) { ART_ST[name] = 'ok'; return A[name]; }
      if (!ART_ST[name] && typeof document !== 'undefined') {
        ART_ST[name] = 'loading';
        var s = document.createElement('script'); s.src = 'art/' + name + '.js'; s.async = true;
        s.onload = function () { ART_ST[name] = window.AFKArt && window.AFKArt[name] ? 'ok' : 'bad'; onChange(name); };
        s.onerror = function () { ART_ST[name] = 'none'; onChange(name); };
        document.head.appendChild(s);
      }
      return null;
    }
    function b64(s, Type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
    // the art's mesh in two parts: metal (the greys: heads, blades, rivets) and the rest (wood, leather, cloth), so the metal takes the tier
    function artGeo(name) {
      if (GEO[name]) return GEO[name];
      var d = artData(name); if (!d) return null;
      var p = b64(d.p, Uint16Array), nn = b64(d.n, Int8Array), cc = b64(d.c, Uint8Array), ix = b64(d.i, d.i32 ? Uint32Array : Uint16Array), B = d.box, nv = p.length / 3;
      var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), metal = new Uint8Array(nv);
      for (var i = 0; i < nv; i++) {
        for (var a = 0; a < 3; a++) { pos[i * 3 + a] = B[a] + (B[a + 3] - B[a]) * p[i * 3 + a] / 65535; nor[i * 3 + a] = nn[i * 3 + a] / 127; col[i * 3 + a] = Math.pow(cc[i * 3 + a] / 255, 2.2); }
        var r = cc[i * 3], g = cc[i * 3 + 1], bb = cc[i * 3 + 2], mx = Math.max(r, g, bb), mn = Math.min(r, g, bb);
        metal[i] = mx > 30 && (mx - mn) / mx < 0.2 ? 1 : 0;
      }
      var sl = TOOLS[name] && TOOLS[name].slim; if (sl) {
        var e0 = [1e9, -1e9, 1e9, -1e9]; for (i = 0; i < nv; i++) if (pos[i * 3 + 1] < sl[2]) { e0[0] = Math.min(e0[0], pos[i * 3]); e0[1] = Math.max(e0[1], pos[i * 3]); e0[2] = Math.min(e0[2], pos[i * 3 + 2]); e0[3] = Math.max(e0[3], pos[i * 3 + 2]); }
        var mx0 = (e0[0] + e0[1]) / 2, mz0 = (e0[2] + e0[3]) / 2;
        for (i = 0; i < nv; i++) { var w = Math.max(0, Math.min(1, (pos[i * 3 + 1] - sl[2]) / (sl[3] - sl[2]))); w = w * w * (3 - 2 * w); pos[i * 3] = mx0 + (pos[i * 3] - mx0) * (sl[0] + (1 - sl[0]) * w); pos[i * 3 + 2] = mz0 + (pos[i * 3 + 2] - mz0) * (sl[1] + (1 - sl[1]) * w); }
      }
      var parts = [[], []];
      for (var t = 0; t < ix.length; t += 3) { var m = metal[ix[t]] + metal[ix[t + 1]] + metal[ix[t + 2]] >= 2 ? 1 : 0; parts[m].push(ix[t], ix[t + 1], ix[t + 2]); }
      var mk = function (list) {
        if (!list.length) return null;
        var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
        g.setIndex(new T.BufferAttribute(nv > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1)); g.computeBoundingSphere(); g.userData.keep = true; return g;
      };
      GEO[name] = { rest: mk(parts[0]), metal: mk(parts[1]), all: mk(Array.prototype.slice.call(ix)), box: B, d: d };
      return GEO[name];
    }
    // the metal of a tier: the colour of our metals, the polish of its ore (the finer metals smoother, brighter), a glow on the last
    function metalMat(tier, temper) {
      var key = 'm' + tier + ':' + (temper || 0);
      if (MATS[key]) return MATS[key];
      var i = Math.max(0, Math.min(11, (tier || 1) - 1)), O = ORE[i] || { metal: 0.85, rough: 0.4, emi: 0 };
      var c = new T.Color(METAL[i] || '#777777').lerp(new T.Color(0xffffff), 0.12 + i * 0.012).multiplyScalar(1.6);
      var m = new T.MeshStandardMaterial({ color: c, vertexColors: true, metalness: Math.min(0.7, O.metal * 0.75), roughness: Math.max(0.14, O.rough * (1 - 0.03 * (temper || 0)) + 0.14) });
      if (i >= 8 && O.emi) { m.emissive = new T.Color(O.emi); m.emissiveIntensity = 0.35; }
      MATS[key] = m; return m;
    }
    function apronMat() { return MATS.apron || (MATS.apron = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: T.DoubleSide })); }
    function restMat() { return MATS.rest || (MATS.rest = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })); }
    // a wooden tool's wood by its tier (the rod: Birch, Ash, Yew, Ironbark, Bloodwood, Ghostwood, Stormoak, Sunwood, Duskwillow,
    // Starpine, Aetherwood, Worldroot), multiplied into the art's own colours; the finer woods glossier
    var WOOD_TINT = ['#fff4e0', '#e8d8c0', '#b89a80', '#a8a8a0', '#c87068', '#e8ecec', '#8a8478', '#ffd890', '#9a88a8', '#7088b8', '#88d0c8', '#c0a070'];
    function woodMat(tier) {
      var i = Math.max(0, Math.min(11, (tier || 1) - 1)), k = 'wood' + i;
      return MATS[k] || (MATS[k] = new T.MeshStandardMaterial({ vertexColors: true, color: new T.Color(WOOD_TINT[i]), roughness: 0.74 - i * 0.03, metalness: 0, emissive: new T.Color(i >= 9 ? WOOD_TINT[i] : 0x000000), emissiveIntensity: i >= 9 ? 0.06 : 0 }));
    }
    function glowMat(col) { var k = 'glow' + col; return MATS[k] || (MATS[k] = new T.MeshStandardMaterial({ color: col, emissive: new T.Color(col), emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 })); }

    // a tool (or a piece of clothing) as a group in its own metres frame (handle +Y, face +Z)
    function artPiece(name, tier, temper, tint) {
      var G = artGeo(name); if (!G) return null;
      var g = new T.Group(), Tl = TOOLS[name]; g.name = 'afkArt:' + name;
      if (Tl && Tl.glow) { var gm = new T.Mesh(G.all, restMat().clone()); gm.material.emissive = new T.Color(Tl.glow); gm.material.emissiveIntensity = 0.8; if (window.AFKPost) window.AFKPost.shine(gm.material, 0.4); g.add(gm); }
      else if (tint) { if (G.rest) g.add(new T.Mesh(G.rest, Tl && Tl.wood ? woodMat(tier) : restMat())); if (G.metal) g.add(new T.Mesh(G.metal, metalMat(tier, temper))); }
      else g.add(new T.Mesh(G.all, restMat()));
      g.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.userData.afkOwn = true; } });
      var box = G.box;
      // (artLen: scale the art to this length; artGrip: hold it this share of its length from the butt, not where the art put the grip)
      if (Tl && (Tl.artLen || Tl.artGrip != null)) {
        var k = Tl.artLen ? Tl.artLen / Math.max(0.05, box[4] - box[1]) : 1, dy = Tl.artGrip != null ? -(box[1] + (box[4] - box[1]) * Tl.artGrip) * k : 0;
        var inner = new T.Group(); while (g.children.length) inner.add(g.children[0]); inner.scale.setScalar(k); inner.position.y = dy; g.add(inner);
        box = [box[0] * k, box[1] * k + dy, box[2] * k, box[3] * k, box[4] * k + dy, box[5] * k];
      }
      var P = { g: g, box: box, art: true, name: name };
      // (a rod that bends: its own copy of the positions, bent along its length each frame by bendRod)
      if (Tl && Tl.bend) {
        var pa = null, rest = null;
        g.traverse(function (m) {
          if (!m.isMesh) return;
          if (!pa) { rest = m.geometry.attributes.position.array.slice(); pa = new T.BufferAttribute(rest.slice(), 3); }
          var gg = new T.BufferGeometry(); gg.setAttribute('position', pa); gg.setAttribute('normal', m.geometry.attributes.normal); gg.setAttribute('color', m.geometry.attributes.color);
          gg.setIndex(m.geometry.index); gg.computeBoundingSphere(); m.geometry = gg; m.frustumCulled = false;
        });
        P.own = true; P.bend = { attr: pa, rest: rest, len: box[4], b: 0 };
      }
      return P;
    }
    // the rod bowed: b metres at the tip toward +Z (the line's side), a quadratic bend kept near its length
    function bendRod(P, b) {
      var Bd = P && P.bend; if (!Bd || !Bd.attr || Math.abs(b - Bd.b) < 2e-4) return;
      Bd.b = b;
      var a = Bd.attr.array, r = Bd.rest, L = Bd.len, L4 = L * L * L * L;
      for (var i = 0; i < a.length; i += 3) {
        var y = r[i + 1]; if (y <= 0) continue;
        var u = y / L; a[i + 2] = r[i + 2] + b * u * u; a[i + 1] = y - 2 * b * b * y * y * y / (3 * L4);
      }
      Bd.attr.needsUpdate = true;
    }
    function rodTip(P) { var b = P.bend ? P.bend.b : 0, L = P.box[4]; return [0, L - 2 * b * b / (3 * L), b]; }
    // the stand-in: the figure's own DC3D weapon (built from the look's basis) or, for the runestone, DC3D's crystal
    function fallbackPiece(name, fig) {
      var Tl = TOOLS[name]; if (!Tl || !Tl.fb) return null;
      if (Tl.fb === 'crystal') {
        var geo = D3.scenery && D3.scenery.crystal ? D3.scenery.crystal() : null; if (!geo) return null;
        geo.computeBoundingBox(); var bb = geo.boundingBox, k = Tl.m / Math.max(0.05, bb.max.y - bb.min.y);
        var g = new T.Group(), m = new T.Mesh(geo, glowMat(Tl.glow || 0xa070ff)); m.scale.setScalar(k); g.add(m); g.name = 'afkFb:crystal';
        return { g: g, box: [bb.min.x * k, bb.min.y * k, bb.min.z * k, bb.max.x * k, bb.max.y * k, bb.max.z * k], art: false, own: true, name: name };
      }
      var r = fig && fig.h.e && fig.h.e.rig, w = fig.afkFbWeapon || (r && r.weapon);
      if (!w) return null;
      fig.afkFbWeapon = w;
      // DC3D's weapon: handle along +Y, head toward +X, fist at its origin; turned so its head faces +Z and scaled to the real length
      if (w.parent) w.parent.remove(w);
      w.position.set(0, 0, 0); w.rotation.set(0, -Math.PI / 2, 0); w.scale.setScalar(1); w.visible = true; w.updateMatrixWorld(true);
      var box = new T.Box3().setFromObject(w);
      var s = Tl.m / Math.max(0.05, box.max.y - box.min.y);
      w.scale.setScalar(s);
      var g = new T.Group(); g.name = 'afkFb:' + Tl.fb; g.add(w);
      return { g: g, box: [box.min.x * s, box.min.y * s, box.min.z * s, box.max.x * s, box.max.y * s, box.max.z * s], art: false, dc: true, name: name };
    }
    // the point (metres, tool frame) where the tool meets the work
    function contactOf(name, box) {
      var Tl = TOOLS[name] || { c: 'end' }, x0 = box[0], y0 = box[1], z0 = box[2], x1 = box[3], y1 = box[4], z1 = box[5];
      if (Tl.c === 'face') return [0, y1 - Math.min(0.05, (y1 - y0) * 0.12), z1];
      if (Tl.c === 'pan') return [0, y1 - (x1 - x0) / 2, (z0 + z1) / 2];
      if (Tl.c === 'mid') return [0, y0 + (y1 - y0) * 0.65, z1 * 0.5];
      return [0, y1, 0];
    }

    // ---------------------------------------------------------------- the work look
    function look(base, spec, trade, tier) {
      var C = CLOTHES[trade]; if (!C) return base;
      var L = JSON.parse(JSON.stringify(base)), g = L.gear || (L.gear = {}), worn = (spec && spec.gear) || {};
      delete g.head; delete g.cape; delete g.offhand; delete g.ranged; L.ranged = false;
      // the chest: the worn one if it suits the work, else plain work clothes
      var wc = worn.chest;
      if (!(wc && C.keep.indexOf(wc.fam) >= 0 && g.chest)) g.chest = { fam: C.fam, tier: C.dt, col: C.col };
      // gloves for the rough trades: worn hide gloves, else plain ones; bare hands for the fine work
      var wh = worn.hands;
      if (C.gloves) { if (!(wh && wh.fam === 'hide' && g.arms)) g.arms = { fam: 'hide', tier: 2, col: C.gloves }; }
      else delete g.arms;
      // legs and boots: what is worn (heroLook made them); plain work ones when nothing is
      if (!worn.legs) g.legs = { fam: 'hide', tier: 0, col: C.leg };
      if (!worn.feet) g.feet = { fam: 'hide', tier: 2, col: '#3a2a1c' };
      // the tool in hand: its DC3D basis until its art file is here (the metal in the tool's tier)
      var S = motion(trade), Tl = S && TOOLS[S.tool], tt = toolTier(trade, spec, tier);
      if (Tl && Tl.fb && Tl.fb !== 'crystal' && !artData(S.tool)) g.weapon = { basis: Tl.fb, tier: Math.min(6, Math.ceil(tt.tier / 2)), col: METAL[Math.max(0, Math.min(11, tt.tier - 1))] };
      else delete g.weapon;
      if (S && S.off) artData(S.off);
      if (C.hat) artData(C.hat);
      if (C.apron) artData(C.apron);
      return L;
    }
    // the tier the tool in hand shows: the hero's own gathering tool (state.tools, its tempering), or for a craft the best metal the
    // hero can smith (else the recipe's)
    function toolTier(trade, spec, tier) {
      var gt = GATHER_TOOL[trade];
      if (gt) return { key: gt, tier: (spec && spec.tools && spec.tools[gt]) || 1, temper: (spec && spec.temper && spec.temper[gt]) || 0 };
      return { key: null, tier: Math.max(1, (spec && spec.smith) || tier || 1), temper: 0 };
    }

    // ---------------------------------------------------------------- IK (damped least squares, numeric Jacobian)
    var JAC = [], E0 = new T.Vector3();
    // the arm worked out outright: the elbow bent until the hand is as far off as the point is, the shoulder turned to it, the elbow out and
    // down - for a point within reach that the search below sticks short of (a big chest's arms cross where a man's do not). True when
    // it lands on it
    var XE = new T.Vector3(), XF = new T.Vector3(), XD = new T.Vector3(), XC = new T.Vector3(), XP = new T.Vector3(), XQ = new T.Quaternion(), XR = new T.Quaternion();
    function exact(ch, tgt) {
      var sh = ch.root, el = ch.j[3].o, P = sh.parent, keep = [sh.rotation.x, sh.rotation.y, sh.rotation.z, el.rotation.x], e0 = ch.err;
      ch.root.updateMatrixWorld(true);
      sh.worldToLocal(el.getWorldPosition(XE)); el.worldToLocal(ch.eff.getWorldPosition(XF));
      P.worldToLocal(XD.copy(tgt)).sub(sh.position); var d = XD.length(), lo = -2.6, hi = -0.02;
      var hx = function (a) { var c = Math.cos(a), s = Math.sin(a); return XC.set(XE.x + XF.x, XE.y + XF.y * c - XF.z * s, XE.z + XF.y * s + XF.z * c); };
      if (hx(hi).length() <= d) lo = hi; else for (var i = 0; i < 16; i++) { var m = (lo + hi) / 2; if (hx(m).length() > d) hi = m; else lo = m; }
      var ph = (lo + hi) / 2; el.rotation.x = ph; hx(ph).normalize(); XD.normalize(); XQ.setFromUnitVectors(XC, XD);
      XC.copy(XE).applyQuaternion(XQ); XC.addScaledVector(XD, -XC.dot(XD)); XP.set(ch.side * 0.9, -1, -0.25); XP.addScaledVector(XD, -XP.dot(XD));
      if (XC.lengthSq() > 1e-8 && XP.lengthSq() > 1e-8) { XC.normalize(); XP.normalize(); var an = Math.atan2(XF.crossVectors(XC, XP).dot(XD), XC.dot(XP)); XQ.premultiply(XR.setFromAxisAngle(XD, an)); }
      sh.quaternion.copy(XQ); sh.updateMatrixWorld(true);
      ch.err = ch.eff.getWorldPosition(E0).distanceTo(tgt);
      if (ch.err < 0.012 || ch.err < e0 * 0.3) return ch.err < 0.012;
      sh.rotation.set(keep[0], keep[1], keep[2]); el.rotation.x = keep[3]; sh.updateMatrixWorld(true); ch.err = e0; return false;
    }
    // from where the limb is, and when that sticks (a joint at its limit) from a few plain seeds: the nearest wins
    function solveBest(ch, tgt, iters) {
      var js = ch.j;
      solve(ch, tgt, iters);
      if (ch.err < 0.012 || !ch.seeds) return;
      if (exact(ch, tgt)) return;
      if (ch.wait > 0) { ch.wait--; return; }   // (out of reach: the seeds are tried again a few frames on, not every frame)
      var best = js.map(function (J) { return J.o.rotation[J.ax]; }), bestE = ch.err;
      for (var s2 = 0; s2 < ch.seeds.length; s2++) {
        var sd = ch.seeds[s2];
        for (var k = 0; k < js.length; k++) js[k].o.rotation[js[k].ax] = sd[k];
        solve(ch, tgt, iters + 4);
        if (ch.err < bestE - 1e-4) { bestE = ch.err; best = js.map(function (J) { return J.o.rotation[J.ax]; }); }
      }
      for (var q = 0; q < js.length; q++) js[q].o.rotation[js[q].ax] = best[q];
      ch.root.updateMatrixWorld(true); ch.err = bestE;
      if (bestE > 0.012) ch.wait = 8;
    }
    // an arm's whole length, shoulder to grip, world units
    function limbLen(ch) {
      if (ch.len) return ch.len;
      var el = ch.j[3].o; ch.root.updateMatrixWorld(true);
      var a = ch.root.getWorldPosition(new T.Vector3()), b = el.getWorldPosition(new T.Vector3()), c = ch.eff.getWorldPosition(new T.Vector3()), w = ch.eff.parent.getWorldPosition(new T.Vector3());
      // (by the bones, whatever the wrist does just then: from the elbow straight to the fist it came out up to a tenth shorter or longer from one visit to the next, and the whole stance with it)
      return (ch.len = a.distanceTo(b) + (ch.side ? b.distanceTo(w) + 0.85 * w.distanceTo(c) : b.distanceTo(c)));
    }
    function solve(ch, tgt, iters) {
      var js = ch.j, n = js.length, h = 1e-3, lam2 = 0.0002;
      for (var it = 0; it < iters; it++) {
        ch.root.updateMatrixWorld(true);
        ch.eff.getWorldPosition(E0);
        var ex = tgt.x - E0.x, ey = tgt.y - E0.y, ez = tgt.z - E0.z;
        if (ex * ex + ey * ey + ez * ez < 1e-8) break;
        for (var k = 0; k < n; k++) {
          var J = js[k], v0 = J.o.rotation[J.ax];
          J.o.rotation[J.ax] = v0 + h; ch.root.updateMatrixWorld(true); ch.eff.getWorldPosition(V2);
          JAC[k * 3] = (V2.x - E0.x) / h; JAC[k * 3 + 1] = (V2.y - E0.y) / h; JAC[k * 3 + 2] = (V2.z - E0.z) / h;
          J.o.rotation[J.ax] = v0;
        }
        var a = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) { var s = 0; for (var q = 0; q < n; q++) s += JAC[q * 3 + r] * JAC[q * 3 + c]; a[r * 3 + c] = s + (r === c ? lam2 : 0); }
        var det = a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
        if (Math.abs(det) < 1e-16) break;
        var inv = [(a[4] * a[8] - a[5] * a[7]) / det, (a[2] * a[7] - a[1] * a[8]) / det, (a[1] * a[5] - a[2] * a[4]) / det,
          (a[5] * a[6] - a[3] * a[8]) / det, (a[0] * a[8] - a[2] * a[6]) / det, (a[2] * a[3] - a[0] * a[5]) / det,
          (a[3] * a[7] - a[4] * a[6]) / det, (a[1] * a[6] - a[0] * a[7]) / det, (a[0] * a[4] - a[1] * a[3]) / det];
        var x0 = inv[0] * ex + inv[1] * ey + inv[2] * ez, x1 = inv[3] * ex + inv[4] * ey + inv[5] * ez, x2 = inv[6] * ex + inv[7] * ey + inv[8] * ez;
        for (var k2 = 0; k2 < n; k2++) {
          var J2 = js[k2], dq = JAC[k2 * 3] * x0 + JAC[k2 * 3 + 1] * x1 + JAC[k2 * 3 + 2] * x2;
          dq = Math.max(-0.5, Math.min(0.5, dq));
          J2.o.rotation[J2.ax] = Math.max(J2.lo, Math.min(J2.hi, J2.o.rotation[J2.ax] + dq));
        }
      }
      ch.root.updateMatrixWorld(true);
      ch.eff.getWorldPosition(E0); ch.err = E0.distanceTo(tgt);
    }

    // ---------------------------------------------------------------- a figure's work kit (grips, chains, saved joint values)
    function kitOf(fig) {
      if (fig.afkWork) return fig.afkWork;
      var r = fig.h.e && fig.h.e.rig; if (!r || !r.arms || r.arms.length < 2 || !r.legs || r.legs.length < 2 || !r.hips || !r.torso) return null;
      var R = r.arms[0], L = r.arms[1];
      if (!R.sh || !R.el || !R.hand || !L.sh || !L.el || !L.hand) return null;
      var gR = new T.Group(); gR.name = 'afkGripR'; gR.position.fromArray(GRIP_R); if (r.afkGripY) gR.position.y = r.afkGripY[0]; R.hand.add(gR);
      var gL = new T.Group(); gL.name = 'afkGripL'; gL.position.fromArray(GRIP_L); if (r.afkGripY) gL.position.y = r.afkGripY[1]; L.hand.add(gL);
      fig.h.object3D.updateMatrixWorld(true);
      var hs = new T.Vector3(); R.hand.getWorldScale(hs);
      var ps = new T.Vector3(); r.hips.parent.getWorldScale(ps);
      var legs = r.legs.map(function (Lg) {
        var left = Lg.s > 0;
        return { Lg: Lg, ch: { root: Lg.hip, eff: Lg.ankle || Lg.knee, j: [{ o: Lg.hip, ax: 'x', lo: -2.3, hi: 0.9 }, { o: Lg.hip, ax: 'z', lo: left ? -0.15 : -0.6, hi: left ? 0.6 : 0.15 }, { o: Lg.knee, ax: 'x', lo: 0, hi: 2.7 }] } };
      });
      var K2 = {
        r: r, gR: gR, gL: gL, handS: hs.x, hipS: ps.y, hipY0: r.hipY || r.hips.position.y, legs: legs, sz: sizeOf(fig),
        arm: [
          { root: R.sh, eff: gR, side: -1, j: [{ o: R.sh, ax: 'x', lo: -3.3, hi: 1.1 }, { o: R.sh, ax: 'z', lo: -1.8, hi: 0.95 }, { o: R.sh, ax: 'y', lo: -1.0, hi: 1.0 }, { o: R.el, ax: 'x', lo: -2.6, hi: -0.02 }],
            seeds: [[-1.2, -0.25, 0, -0.6], [-2.4, -0.4, 0, -0.8], [-0.6, -0.6, 0, -1.6], [-1.3, 0.5, 0.3, -1.0], [-0.4, -1.3, 0, -0.4]] },
          { root: L.sh, eff: gL, side: 1, j: [{ o: L.sh, ax: 'x', lo: -3.3, hi: 1.1 }, { o: L.sh, ax: 'z', lo: -0.95, hi: 1.8 }, { o: L.sh, ax: 'y', lo: -1.0, hi: 1.0 }, { o: L.el, ax: 'x', lo: -2.6, hi: -0.02 }],
            seeds: [[-1.2, 0.25, 0, -0.6], [-2.4, 0.4, 0, -0.8], [-0.6, 0.6, 0, -1.6], [-1.3, -0.5, -0.3, -1.0], [-0.4, 1.3, 0, -0.4]] }
        ],
        hz0: window.AFKFight ? window.AFKFight.hipZ(fig, r) : r.hips.position.z, lean: new T.Vector3(), legLen: 0, mo: null, moOn: false,
        tool: null, toolKey: '', off: null, offKey: '', hat: null, hatKey: '', apron: null, apronKey: '', last: null
      };
      var J = [];
      var add = function (obj, kind, ax) { J.push({ o: obj, k: kind, ax: ax }); };
      add(r.hips, 'position', 'x'); add(r.hips, 'position', 'y'); add(r.hips, 'position', 'z'); add(r.hips, 'rotation', 'y'); add(r.hips, 'rotation', 'z');
      add(r.hips, 'rotation', 'x'); if (r.head) add(r.head, 'rotation', 'z');   // (a clip turns these too)
      r.legs.forEach(function (Lg) { if (Lg.ankle) { add(Lg.ankle, 'rotation', 'y'); add(Lg.ankle, 'rotation', 'z'); } });
      var l0 = r.legs[0], la = new T.Vector3(), lb = new T.Vector3(), lc = new T.Vector3();
      if (l0.ankle) { l0.hip.getWorldPosition(la); l0.knee.getWorldPosition(lb); l0.ankle.getWorldPosition(lc); K2.legLen = la.distanceTo(lb) + lb.distanceTo(lc); }
      add(r.torso, 'rotation', 'x'); add(r.torso, 'rotation', 'y'); add(r.torso, 'rotation', 'z');
      if (r.head) { add(r.head, 'rotation', 'x'); add(r.head, 'rotation', 'y'); }
      [R, L].forEach(function (A) { add(A.sh, 'rotation', 'x'); add(A.sh, 'rotation', 'y'); add(A.sh, 'rotation', 'z'); add(A.el, 'rotation', 'x'); add(A.hand, 'rotation', 'x'); add(A.hand, 'rotation', 'z'); });
      r.legs.forEach(function (Lg) { add(Lg.hip, 'rotation', 'x'); add(Lg.hip, 'rotation', 'y'); add(Lg.hip, 'rotation', 'z'); add(Lg.knee, 'rotation', 'x'); if (Lg.ankle) add(Lg.ankle, 'rotation', 'x'); });
      K2.J = J; K2.dc = new Float32Array(J.length); K2.sol = new Float32Array(J.length);
      K2.limb = J.map(function (j) { return j.o !== r.hips && j.o !== r.torso && j.o !== r.head; });
      fig.afkWork = K2;
      return K2;
    }
    function dropPiece(P) {
      if (!P) return;
      if (P.g.parent) P.g.parent.remove(P.g);
      if (P.own) P.g.traverse(function (m) { if (m.geometry) m.geometry.dispose(); });
    }
    // ---------------------------------------------------------------- the fishing line and its float (world pieces)
    var FLOAT_GEO = null, FLOAT_MAT = null, LINE_MAT = null, LINE_N = 24;
    // a cork float: a dark stem, the cork body, a white band and a red cap (a lathe in metres, its foot at the origin)
    function floatGeo() {
      if (FLOAT_GEO) return FLOAT_GEO;
      var pr = [[0, 0], [0.0025, 0.0], [0.0028, 0.025], [0.009, 0.04], [0.016, 0.055], [0.019, 0.07], [0.016, 0.085], [0.009, 0.097], [0.0042, 0.103], [0.004, 0.13], [0.0038, 0.142], [0, 0.145]];
      var g = new T.LatheGeometry(pr.map(function (q) { return new T.Vector2(q[0], q[1]); }), 14);
      var pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new T.Color();
      for (var i = 0; i < pos.count; i++) {
        var y = pos.getY(i);
        c.set(y < 0.03 ? 0x3a2e22 : y < 0.072 ? 0xb08a58 : y < 0.1 ? 0xe8e2d4 : 0xc8281e).convertSRGBToLinear();
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals(); g.translate(0, -0.06, 0); g.userData.keep = true;
      FLOAT_GEO = g; FLOAT_MAT = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
      LINE_MAT = new T.MeshBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.9 });   // (dark linen line: it reads on the pale water)
      return g;
    }
    function lineKit(K2, O) {
      if (K2.fl) return K2.fl;
      floatGeo();
      // the line: a thin four-sided tube along LINE_N points (a GL line is one pixel, lost on the water), rebuilt in place each frame
      var lg = new T.BufferGeometry(), idx = [];
      lg.setAttribute('position', new T.BufferAttribute(new Float32Array(LINE_N * 4 * 3), 3));
      for (var i = 0; i < LINE_N - 1; i++) for (var j = 0; j < 4; j++) { var a0 = i * 4 + j, a1 = i * 4 + (j + 1) % 4; idx.push(a0, a0 + 4, a1, a1, a0 + 4, a1 + 4); }
      lg.setIndex(idx);
      var line = new T.Mesh(lg, LINE_MAT); line.frustumCulled = false; line.name = 'afkFishLine';
      line.userData.pts = new Float32Array(LINE_N * 3);
      var fl = new T.Mesh(FLOAT_GEO, FLOAT_MAT); fl.scale.setScalar(WPM * 1.5); fl.castShadow = true; fl.name = 'afkFloat';   // (a big pike float: it reads at the scene's distance)
      K2.fl = { line: line, float: fl, pos: new T.Vector3(), rel: new T.Vector3(), from: new T.Vector3(), t: null, init: false, on: false };
      return K2.fl;
    }
    function lineShow(K2, O, on) {
      var F = K2.fl; if (!F) return;
      if (on && !F.on && O.parent) { O.parent.add(F.line); O.parent.add(F.float); F.on = true; F.init = false; }
      else if (!on && F.on) { if (F.line.parent) F.line.parent.remove(F.line); if (F.float.parent) F.float.parent.remove(F.float); F.on = false; }
    }
    // where the float is at track time t (the rod's tip at the world point tw), and the line between
    var FV = new T.Vector3(), FW = new T.Vector3(), FC = new T.Vector3();
    function fishLine(K2, O, S, kt, tw, dt, hooks) {
      var F = K2.fl, X = S.fish, t = kt.t, st = STATION.fishing, prev = F.t;
      FW.set(st.x, WATER_Y, st.z);
      var hang = FV.copy(tw); hang.y -= 0.085;
      var sag = 0, phase;
      if (!F.init) { F.pos.copy(hang); F.init = true; }
      if (t > X.cast && t < X.land) {
        phase = 'fly';
        if (prev != null && prev <= X.cast && hooks && hooks.cast) hooks.cast();
        if (prev == null || prev <= X.cast || prev >= X.land) F.rel.copy(F.pos);
        var u = (t - X.cast) / (X.land - X.cast), e = 1 - Math.pow(1 - u, 1.6);
        F.pos.lerpVectors(F.rel, FW, e); F.pos.y += Math.sin(Math.PI * u) * 0.32 * (1 - u * 0.3);
        sag = 0.04;
      } else if (t >= X.land && t < 0) {
        phase = 'wait';
        if (prev != null && prev < X.land && hooks && hooks.splash) hooks.splash(FW, 0.6);
        // bobbing, and the bite just before the strike: quick dips
        var bob = 0.004 * Math.sin(Tm * 2.6) + 0.002 * Math.sin(Tm * 4.3), bite = t > -0.5 ? (t + 0.5) / 0.5 : 0;
        F.pos.set(FW.x + 0.01 * Math.sin(Tm * 0.7), WATER_Y + 0.004 + bob - bite * 0.016 * (0.5 + 0.5 * Math.sin(t * 46)), FW.z);
        sag = bite > 0 ? 0.1 : 0.22;
      } else if (t >= 0 && t < X.home) {
        phase = 'reel';
        if (prev == null || prev < 0 || prev >= X.home) F.from.copy(F.pos);
        if (t < X.reel) { F.pos.copy(F.from); F.pos.y = WATER_Y + 0.01; }
        else {
          var v = (t - X.reel) / (X.home - X.reel), ev = v * v * (3 - 2 * v);
          F.pos.lerpVectors(F.from, hang, ev); F.pos.y += Math.sin(Math.PI * v) * 0.12 * v;
        }
        sag = 0.02;
      } else {
        phase = 'hang';
        F.pos.lerp(hang, 1 - Math.exp(-dt * 9));
      }
      F.t = t; F.phase = phase;
      F.float.position.copy(F.pos);
      // the line: tip to float, sagging as the phase has it (a quadratic curve; its middle sags half the control's drop)
      var a = F.line.userData.pts, d = tw.distanceTo(F.pos);
      FC.addVectors(tw, F.pos).multiplyScalar(0.5); FC.y -= sag * d * 2;
      for (var i = 0; i < LINE_N; i++) {
        var s2 = i / (LINE_N - 1), m0 = (1 - s2) * (1 - s2), m1 = 2 * s2 * (1 - s2), m2 = s2 * s2;
        a[i * 3] = m0 * tw.x + m1 * FC.x + m2 * F.pos.x;
        a[i * 3 + 1] = Math.max(WATER_Y + 0.002, m0 * tw.y + m1 * FC.y + m2 * F.pos.y);
        a[i * 3 + 2] = m0 * tw.z + m1 * FC.z + m2 * F.pos.z;
      }
      tubeLine(F.line, a, 0.0028);
    }
    // the tube around the line's points: four corners square to each point's tangent
    function tubeLine(m, a, r) {
      var o = m.geometry.attributes.position.array, n = a.length / 3;
      for (var i = 0; i < n; i++) {
        var i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
        var tx = a[i1 * 3] - a[i0 * 3], ty = a[i1 * 3 + 1] - a[i0 * 3 + 1], tz = a[i1 * 3 + 2] - a[i0 * 3 + 2], tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        // u = t x up (or x), w = t x u
        var ux = ty * 0 - tz * 1, uy = tz * 0 - tx * 0, uz = tx * 1 - ty * 0, ul = Math.hypot(ux, uy, uz);
        if (ul < 1e-3) { ux = 0; uy = tz; uz = -ty; ul = Math.hypot(ux, uy, uz) || 1; }
        ux /= ul; uy /= ul; uz /= ul;
        var wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux;
        for (var j = 0; j < 4; j++) {
          var cu = j === 0 ? r : j === 2 ? -r : 0, cw = j === 1 ? r : j === 3 ? -r : 0, k = (i * 4 + j) * 3;
          o[k] = a[i * 3] + ux * cu + wx * cw; o[k + 1] = a[i * 3 + 1] + uy * cu + wy * cw; o[k + 2] = a[i * 3 + 2] + uz * cu + wz * cw;
        }
      }
      m.geometry.attributes.position.needsUpdate = true;
    }
    function detach(fig) {
      var K2 = fig && fig.afkWork; if (!K2) return;
      dropPiece(K2.tool); dropPiece(K2.off); dropPiece(K2.stock); dropPiece(K2.hat); dropPiece(K2.apron); lineShow(K2, null, false);
      if (K2.r.afkHands) { K2.r.afkHands.free(0); K2.r.afkHands.free(1); }
      if (K2.gR.parent) K2.gR.parent.remove(K2.gR); if (K2.gL.parent) K2.gL.parent.remove(K2.gL);
      fig.afkWork = null;
    }
    // a tool into a grip: its metres frame scaled into the hand's units
    // the timber under the saw (a trade's `stock`: what it stands on, in heights over the ground; its thickness, depth, its two ends to the
    // cut's right and left): a squared balk with its grain drawn on, a kerf where the blade goes in
    var STOCK = null;
    function stockMats() {
      if (STOCK) return STOCK;
      var tex = function (end) {
        var c = document.createElement('canvas'), g = c.getContext('2d'), s = 7, rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; }, i, x; c.width = end ? 256 : 1024; c.height = 256;
        g.fillStyle = '#b98a58'; g.fillRect(0, 0, c.width, 256);
        for (i = 0; i < (end ? 26 : 90); i++) {
          g.strokeStyle = 'rgba(' + (rnd() < 0.7 ? '96,62,34,' : '226,186,132,') + (0.1 + rnd() * 0.25).toFixed(2) + ')'; g.lineWidth = 0.6 + rnd() * 2.4; g.beginPath();
          if (end) g.arc(90, 330, 90 + i * 11 + rnd() * 4, 0, 7); else { var y = rnd() * 256, a = 3 + rnd() * 7, p = rnd() * 6; for (x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x / 210 + p) * a + Math.sin(x / 57 + p * 3) * 0.8); }
          g.stroke();
        }
        for (i = 0; i < c.width * 6; i++) { g.fillStyle = 'rgba(70,44,22,' + (rnd() * 0.12).toFixed(3) + ')'; g.fillRect(rnd() * c.width, rnd() * 256, end ? 1.5 : 6 + rnd() * 22, 1); }
        var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshStandardMaterial({ map: t, roughness: 0.82, metalness: 0 });
      };
      var side = tex(false), end = tex(true); STOCK = { m: [end, end, side, side, side, side], dark: new T.MeshStandardMaterial({ color: 0x2a1a0e, roughness: 1 }) }; return STOCK;
    }
    function stockPiece(S, sz) {
      var k = fullKey(S, S.track[0][1], sz), k0 = fullKey(S, S.track[0][1], 1), q = S.stock, p = k.p, M = stockMats(), g = new T.Group(), top = p[1] - (k0.p[1] - q.top), bot = p[1] - (k0.p[1] - q.on), L = q.right + q.left;
      var b = new T.Mesh(new T.BoxGeometry(L, top - bot, q.deep), M.m), c = new T.Mesh(new T.BoxGeometry(0.006, q.kerf + 0.0008, q.deep + 0.0012), M.dark);
      b.position.set((q.left - q.right) / 2, (bot + top) / 2, 0); c.position.set(0, top - q.kerf / 2 + 0.0004, 0); b.castShadow = b.receiveShadow = true; g.add(b, c); g.position.set(p[0], 0, p[2] + q.z); g.name = 'work:stock';
      return { g: g, own: true };
    }
    function mount(K2, grip, name, tt, fig) {
      var P = artPiece(name, tt.tier, tt.temper, true) || fallbackPiece(name, fig);
      if (!P) return null;
      // (a short hero's tools are made for it: smaller by about half of what it is under a man's size)
      var ts = toolSize(K2.sz || 1);
      P.g.scale.multiplyScalar(WPM * ts / K2.handS); grip.add(P.g);
      P.c = contactOf(name, P.box).map(function (v) { return v * ts; }); P.tip = contactOf(name, P.box); P.ts = ts;
      // the second hand on a long handle (kept on the handle the model has)
      var two = (TOOLS[name] || {}).two;
      // (a handle set off the art's own line, as a saw's pistol grip is: the fist on it, the tool hung from there)
      P.hold = P.art && (TOOLS[name] || {}).hold || null; if (P.hold) P.g.position.fromArray(P.hold.at).multiplyScalar(-P.g.scale.x);
      P.two = !!two; P.s2 = two ? Math.max(P.box[1] + 0.03, Math.min(P.box[4] * 0.8, two)) : 0;
      return P;
    }
    // the fingers on what this trade puts in each hand (a realistic body's: body3d's r.afkHands), and the grips moved to where those fists are
    function takeHold(K2, S) {
      // (a hand whose fingers could not be read: the handle through the middle of its fist all the same)
      if (K2.r.afkFist && K2.fistOf !== K2.r.afkFist) { K2.fistOf = K2.r.afkFist; [K2.gR, K2.gL].forEach(function (g, i) { if (!K2.r.afkHands || !K2.r.afkHands.has(i)) { g.position.copy(K2.r.afkFist(i)); K2.arm[i].len = 0; } }); }
      var Hd = K2.r.afkHands; if (!Hd) { if (K2.held && !K2.r.afkFist) { K2.gR.position.fromArray(GRIP_R); K2.gL.position.fromArray(GRIP_L); if (K2.r.afkGripY) { K2.gR.position.y = K2.r.afkGripY[0]; K2.gL.position.y = K2.r.afkGripY[1]; } K2.arm[0].len = K2.arm[1].len = 0; K2.held = null; } return null; }
      var P = K2.tool, F = K2.off, two = P && P.two, key = Hd.n + '|' + (P ? P.name + P.art : '') + '|' + (F ? F.name : two ? 'two' : S.lh || '');
      var list = function (Q, y) { var o = []; Q.g.updateMatrix(); Q.g.children.forEach(function (c) { c.updateMatrix(); }); Q.g.traverse(function (m) { if (!m.isMesh) return; var M = new T.Matrix4(); for (var q = m; q && q !== Q.g.parent; q = q.parent) { q.updateMatrix(); M.premultiply(q.matrix); } if (y) M.premultiply(new T.Matrix4().makeTranslation(0, -y * Q.g.scale.y, 0)); if (Q.hold) M.premultiply(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V1.fromArray(Q.hold.dir).normalize(), V2.set(0, 1, 0)))); o.push([m.geometry, M]); }); return o; };
      if (K2.held !== key) {
        var To = P && TOOLS[P.name]; if (To && To.fist && Hd.has(0) && !Hd.tool(0, P.name + P.art + P.ts, list(P, 0), To, true)) return false;   // (a closed fist round it is sought over some frames)
        K2.held = key; var W = P && Hd.tool(0, P.name + P.art + P.ts, list(P, 0), TOOLS[P.name]); if (!W) Hd.free(0);
        var L = F ? Hd.tool(1, F.name + F.ts, list(F, 0)) : two ? Hd.tool(1, 'two' + P.name + P.art + P.ts, list(P, P.s2)) : S.lh === 'rod' ? Hd.rod(1, 0.012) : null; if (!L) Hd.free(1);
        [[W, K2.gR], [L, K2.gL]].forEach(function (q) { if (q[0]) q[1].position.copy(q[0].c); }); K2.arm[0].len = K2.arm[1].len = 0;
      }
      return Hd;
    }
    // a brimmed hat's underside (its own metres: how low the brim hangs, where a muzzle starts - further out than any nose - and the brim's radius)
    var BRIM = { hat_brim: { y: -0.157, r: 0.16, R: 0.225 } };
    // the hat on the head, the apron on the hips (metres frames scaled by the hero's size)
    function wearArt(K2, fig, name, where) {
      // (on a realistic body: laid on its chest and skinned to it, body3d's wearApron)
      if (where === 'hips' && K2.r.afkApron) {
        var Ga = artGeo(name); if (!Ga) return null;
        var ga = K2.r.afkApron([Ga.all], [apronMat()]); fig.h.object3D.add(ga); ga.updateMatrixWorld(true);
        return { g: ga, box: Ga.box, art: true, name: name, on: K2.r.afkApron };
      }
      var P = artPiece(name, 1, 0, false); if (!P) return null;
      var r = K2.r, O = fig.h.object3D, hH = fig.h.height || 0.86, k = WPM * hH / 0.86, ws = new T.Vector3();
      O.updateMatrixWorld(true);
      if (where === 'head') {
        var hd = r.head; if (!hd) return null; hd.getWorldScale(ws);
        // the head's own shape in its own frame (whatever the pose is now): the hat sits on its top, square to the head
        var bb = new T.Box3(), tb = new T.Box3(), inv = new T.Matrix4().copy(hd.matrixWorld).invert(), mm = new T.Matrix4();
        // (a realistic body's own head, when body3d put one on: r.afkHeadBox, in the head's frame; else DC3D's head mesh)
        if (r.afkHeadBox) bb.set(new T.Vector3().fromArray(r.afkHeadBox, 0), new T.Vector3().fromArray(r.afkHeadBox, 3));
        else hd.traverse(function (m) {
          if (!m.isMesh || !m.geometry || m.userData.afkOwn || !m.visible) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          tb.copy(m.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, m.matrixWorld)); bb.union(tb);
        });
        if (!bb.isEmpty()) V1.set((bb.min.x + bb.max.x) / 2, bb.max.y - (bb.max.y - bb.min.y) * 0.04, (bb.min.z + bb.max.z) / 2 - (bb.max.z - bb.min.z) * 0.04);
        else { hd.getWorldPosition(V1); V2.set(0, 0, 0); O.localToWorld(V2); V1.y = V2.y + hH * 0.985; hd.worldToLocal(V1); }
        P.g.position.copy(V1); P.g.rotation.set(r.afkHatTip || 0, 0, 0); P.g.scale.setScalar(k / ws.x); hd.add(P.g);   // (afkHatTip, body3d: tipped back off a snout)
        // (a brim over a long snout: the hat pushed back on the head until the muzzle is clear of the brim's underside)
        if (BRIM[name] && r.afkHeadPts) {
          var kk = P.g.scale.x, pts = r.afkHeadPts(), low = BRIM[name], clear = function (t) {
            var c = Math.cos(t), s = Math.sin(t), m = 1e9;
            pts.forEach(function (q) { var y = (q.y - V1.y) / kk, z = (q.z - V1.z) / kk, x = (q.x - V1.x) / kk, y1 = y * c + z * s, z1 = -y * s + z * c, ra = Math.hypot(x, z1); if (z1 > low.r && ra < low.R + 0.01) m = Math.min(m, low.y - y1); });
            return m;
          };
          var tl = -(r.afkHatTip || 0), mx = Math.max(0.4, tl + 0.2); while (tl < mx && clear(tl) < 0.018) tl += 0.02; P.g.rotation.x = -tl; P.tilt = tl;
        }
        P.headBox = bb.isEmpty() ? null : [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z]; P.bodyBox = r.afkHeadBox || null;
      } else {
        var hp = r.hips; hp.getWorldScale(ws);
        var front = 0.085 * hH / 0.86;
        V1.set(0, 0.5 * hH / 0.86, front); O.localToWorld(V1); hp.worldToLocal(V1);
        P.g.position.copy(V1); P.g.scale.setScalar(k / ws.x); hp.add(P.g);
      }
      return P;
    }

    // ---------------------------------------------------------------- the clock and the pose
    var cyc = { t0: -9, dur: 2, hitOnce: false, n: 0 }, Tm = 0, blend = 0, lastTrade = null, stat = { pose: null, phase: 0, impacts: 0, key: null, tip: null };
    var fired = -1, poseTrade = null;
    // an action began: the one before it ended now, on its last stroke (unless this is the task's first)
    function cycle(dur) {
      var ran = Tm - cyc.t0;
      cyc.hitOnce = ran > cyc.dur * 0.7 && ran < cyc.dur * 1.4;
      cyc.t0 = Tm; cyc.dur = Math.max(0.3, dur || 2); cyc.n++;
    }
    // the two keys of this moment and the mix between them
    function keyAt(S, now, tr0, nn) {
      if (now - cyc.t0 > cyc.dur * 1.6) { cyc.t0 += cyc.dur * Math.floor((now - cyc.t0) / cyc.dur); cyc.n++; cyc.hitOnce = true; }   // (no events: the clock rolls on)
      var u = Math.max(0, now - cyc.t0), s = cyc.dur / (nn || S.n), tr = tr0 || S.track;
      if (S.kind === 'loop') {
        var ph = (u / s) % 1, i = 0;
        while (i < tr.length - 2 && ph >= tr[i + 1][0]) i++;
        var a = tr[i], b = tr[i + 1], w = (ph - a[0]) / Math.max(1e-6, b[0] - a[0]);
        return { a: a[1], b: b[1], w: ease(Math.max(0, Math.min(1, w)), b[2]), stroke: cyc.n * 64 + Math.floor(u / s), phase: u / cyc.dur, hit: ph < 0.06, lp: ph };
      }
      // strokes land at s, 2s ... n s (the last as the action ends); around each, the track's seconds (squeezed when strokes are quick)
      var k = Math.floor(u / s), tA = u - k * s, tB = s - tA;
      var first = tr[0][0], lastT = tr[tr.length - 1][0], sc = Math.min(1, s / (lastT - first));
      var t;
      if (k > 0 || cyc.hitOnce) { if (tA <= lastT * sc) t = tA / sc; else if (tB <= -first * sc) t = -tB / sc; else t = lastT; }
      else t = tB <= -first * sc ? -tB / sc : first;   // the first stroke of a task: from the ready stance
      var j = 0;
      while (j < tr.length - 2 && t >= tr[j + 1][0]) j++;
      var A = tr[j], B = tr[j + 1], ww = (t - A[0]) / Math.max(1e-6, B[0] - A[0]);
      return { a: A[1], b: B[1], w: ease(Math.max(0, Math.min(1, ww)), B[2]), stroke: cyc.n * 64 + k, phase: u / cyc.dur, hit: (k > 0 || cyc.hitOnce) && tA <= 0.06, last: k === 0, t: t, rn: 1 / sc };
    }
    // the keys of a moment of a recorded clip (seconds around the impact, or of a loop its share): what the clip does not say - the left hand's own place - is still the trade's track
    function trackAt(S, C, t, kt) {
      var tr = S.ctrack || S.track, x = S.kind === 'loop' ? t / C.last : t, i = 0; x = Math.max(tr[0][0], Math.min(tr[tr.length - 1][0], x));
      while (i < tr.length - 2 && x >= tr[i + 1][0]) i++;
      kt.a = tr[i][1]; kt.b = tr[i + 1][1]; kt.w = ease(Math.max(0, Math.min(1, (x - tr[i][0]) / Math.max(1e-6, tr[i + 1][0] - tr[i][0]))), tr[i + 1][2]); return kt;
    }
    var NUMS = ['d', 'ln', 'tw', 'tz', 'hy', 'hx', 'bd'], VECS = ['f', 'p', 'g', 'v', 'a', 'l', 'lp', 'lv', 'la'];
    // (over: a trade's clipAt - what its keys say otherwise while its recorded clip plays)
    function fullKey(S, name, sz, over) {
      var k = S.keys[name], b = S.base, o = {};
      NUMS.forEach(function (n) { o[n] = k[n] != null ? k[n] : b[n] != null ? b[n] : 0; });
      VECS.forEach(function (n) { o[n] = k[n] !== undefined ? k[n] : b[n] !== undefined ? b[n] : null; });
      if (over) for (var ov in over) o[ov] = over[ov];
      if (k.g && !('p' in k)) o.p = null;
      if (k.p && !('g' in k)) o.g = null;
      if (!o.f) o.f = FEET;
      o.on = !!(S.stir && S.stir.key === name);
      return sz && sz < 1 ? small(S, o, sz, liftOf(S, sz)) : o;
    }
    // a short hero (a Halfling, a Gnome, a Dwarf: its figure under SMALL of a man's height): the keys were made for a man's reach, so
    // they are drawn in - the feet and the hands' places across the ground by its size, the hips' drop too, and their heights by its
    // size where the motion is the body's own (a wind-up overhead, a stone held up, a rod), but kept at the work's own height near
    // the contact (the anvil's face, the bench, the brazier: those stand where they stand), blended over 0.3 of a man's units. At a
    // `step` trade it stands on a chest `lift` high (the work's height x what it lacks of a man's size) (world units; the figure's frame rises with it, the work's height does not)
    var SMALL = 0.9;
    function toolSize(sz) { return 1 - (1 - sz) * 0.55; }
    function liftOf(S, sz) { return S && S.step && sz && sz < 1 ? +((1 - sz) * (contactY(S) + (S.up || 0))).toFixed(4) : 0; }
    function contactY(S) {
      if (S._yc !== undefined) return S._yc;
      var at = S.at === 'H' ? 'H' : S.at === 0 ? S.track[0][1] : null, k = at && S.keys[at];
      return (S._yc = !S.tree && !S.low && k && k.p ? k.p[1] : null);
    }
    function small(S, o, s, lift) {
      var yc = contactY(S), q = {}, n;
      for (n in o) q[n] = o[n];
      var pt = function (a) {
        if (!a || typeof a === 'string') return a;
        // (the body's own heights a little lower again: a short hero's shoulders sit lower for its height than a man's)
        var kk = yc != null && o.on ? 1 : yc != null ? Math.max(0, Math.min(1, 1 - Math.abs(a[1] - yc) / 0.3)) : 0, yb = a[1] * s * 0.92;
        var y = yb + (yc != null ? (a[1] - lift - yb) * kk : 0);   // (a hand laid on the board beside the cut keeps its own height over it)
        return [a[0] * s, y, a[2] * s + (S.step ? 0.13 * (1 - s) : 0)];   // (at a bench a little further out: it stands clear of the edge, its arms not folded up against it)
      };
      ['p', 'g', 'l', 'lp'].forEach(function (n) { q[n] = pt(o[n]); });
      // (its tool is not as much smaller as it is (toolSize): the working end that much further out, so the fist is as far from the body as a
      // man's is for his size and not in its ribs)
      [['p', 'v', S.tool], ['lp', 'lv', S.off]].forEach(function (e) {
        var t = TOOLS[e[2]]; if (!q[e[0]] || !t || !o[e[1]]) return;
        var v = norm(o[e[1]]), l = t.m * (t.c === 'mid' ? 0.6 : 0.95) * WPM * (toolSize(s) - s); q[e[0]] = [q[e[0]][0] + v[0] * l, q[e[0]][1], q[e[0]][2] + v[2] * l];
      });
      q.f = o.f.map(function (v) { return v * s; });
      q.d = o.d * s;
      return q;
    }
    // the figure's size against a man's (1 for anyone over SMALL of it: the keys as made)
    function sizeOf(fig) { var H = fig && fig.h && fig.h.e && fig.h.e.dcH, sz = H ? H / 0.86 : 1; return sz < SMALL ? sz : 1; }
    // a key with its tool's grip worked out: g = p - R c (the tool's frame: x, v (handle), f (face))
    function gripOf(key, P, which) {
      var lft = which === 'l', p = lft ? key.lp : key.p, g = lft ? null : key.g, v = lft ? key.lv : key.v, a = lft ? key.la : key.a;
      v = norm(v || [0, 0, 1]); a = a || [-1, 0, 0];
      var f = cross(v, a); if (Math.hypot(f[0], f[1], f[2]) < 1e-3) f = cross(v, [0, 0, 1]); f = norm(f);
      var x = cross(v, f);
      if (g) return { g: g, v: v, f: f, x: x };
      if (!p) return null;
      var c = P ? P.c : [0, 0, 0], cw = [c[0] * WPM, c[1] * WPM, c[2] * WPM];
      return { g: [p[0] - (x[0] * cw[0] + v[0] * cw[1] + f[0] * cw[2]), p[1] - (x[1] * cw[0] + v[1] * cw[1] + f[1] * cw[2]), p[2] - (x[2] * cw[0] + v[2] * cw[1] + f[2] * cw[2])], v: v, f: f, x: x };
    }
    function mixGrip(A, B, w) {
      if (!A) return B; if (!B) return A;
      var v = norm(lerpA(A.v, B.v, w)), f0 = lerpA(A.f, B.f, w), d = f0[0] * v[0] + f0[1] * v[1] + f0[2] * v[2];
      var f = norm([f0[0] - v[0] * d, f0[1] - v[1] * d, f0[2] - v[2] * d]);
      return { g: lerpA(A.g, B.g, w), v: v, f: f, x: cross(v, f) };
    }
    // the tool's frame (hero frame) -> world quaternion
    function toolQuat(O, G, out) {
      M1.makeBasis(V1.fromArray(G.x), V2.fromArray(G.v), V3.fromArray(G.f));
      out.setFromRotationMatrix(M1);
      return out.premultiply(O.getWorldQuaternion(Q2));
    }
    function setGripQuat(grip, wq) { grip.parent.updateMatrixWorld(true); grip.parent.getWorldQuaternion(Q1); grip.quaternion.copy(Q1.invert().multiply(wq)); }

    // ---------------------------------------------------------------- a recorded motion (motion3d.js) on the rig
    // The clip gives the hips' place and turn, the chest's and the head's turn, where the feet stand and how they are turned, the
    // striking fist's path from its shoulder and the haft's way; all in this body's own leg and arm lengths. What is left to the
    // searches below: the legs to their planted feet (the ankles then turned so the soles lie flat), the arms to the haft, and the
    // corrections: in the wood the head of the tool stays where it struck (this body's own impact point, where place() stands it),
    // the grip drawn in where the second hand could not follow, the hips lowered where a leg is too short.
    var MO = {}, MQ = new T.Quaternion(), MQ2 = new T.Quaternion(), ME = new T.Euler(0, 0, 0, 'YXZ'), lastKit = null;
    function clipOf(S) { var AM = window.AFKMotion; return S && S.clip && AM && !AM.isOff() ? AM.clip(S.clip, onChange) : null; }
    function clipTrack(C, S) { if (C.v === 2) return C.kind === 'loop' ? S.track : C._tr || (C._tr = [[C.first, S.track[0][1]], [0, S.at || S.track[0][1]], [C.last, S.track[0][1]]]);
      return C._tr || (C._tr = [[C.first, 'R'], [0, 'H', 'in'], [C.last, 'R']]); }
    function clipBody(K2, O, B) {
      var r = K2.r, hs = K2.hipS;
      r.hips.position.set(B.hip[0] / hs, B.hip[1] / hs, K2.hz0 + B.hip[2] / hs);
      r.hips.quaternion.fromArray(B.hq); r.torso.quaternion.fromArray(B.tq); if (r.head) r.head.quaternion.fromArray(B.nq);
      O.updateMatrixWorld(true);
    }
    // the legs worked out, not sought (a search from a wide stance with a foot turned far out folds the leg up): the knee where two
    // lengths meet, on the side the foot points to (and a little the way the hips face), the thigh turned so the knee's hinge lies
    // across that; then the sole flat on the ground, turned as the clip's foot is, the heel up where the clip lifts it
    var LA = new T.Vector3(), LH = new T.Vector3(), LK = new T.Vector3(), LP = new T.Vector3(), LX = new T.Vector3(), LY = new T.Vector3(), LZ = new T.Vector3(), LM = new T.Matrix4();
    function clipFeet(K2, O, B) {
      var yawH = 2 * Math.atan2(B.hq[1], B.hq[3]), qO = O.getWorldQuaternion(Q2).clone(), ws = O.getWorldScale(V1).x;
      for (var i = 0; i < 2; i++) {
        var Lg = K2.legs[i], f = B.foot[Lg.Lg.s > 0 ? 0 : 1], hip = Lg.Lg.hip, knee = Lg.Lg.knee, ank = Lg.Lg.ankle; if (!ank) continue;
        if (!Lg.l1) { hip.getWorldPosition(LH); knee.getWorldPosition(LK); ank.getWorldPosition(LA); Lg.l1 = LH.distanceTo(LK) / ws; Lg.l2 = LK.distanceTo(LA) / ws; }
        hip.getWorldPosition(LH); O.worldToLocal(LH); LA.set(f.x, f.y, f.z).sub(LH);
        var l1 = Lg.l1, l2 = Lg.l2, d0 = LA.length(), d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min((l1 + l2) * 0.9985, d0));
        Lg.ch.err = Math.max(0, d0 - d) * ws; LA.multiplyScalar(1 / (d0 || 1));
        var yk = f.yaw * 0.65 + yawH * 0.35; LP.set(Math.sin(yk), 0.15, Math.cos(yk)); LP.addScaledVector(LA, -LP.dot(LA)).normalize();
        var ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
        LY.copy(LA).multiplyScalar(-ca).addScaledVector(LP, -sa);                        // up the thigh (knee to hip)
        LZ.copy(LP).addScaledVector(LY, -LP.dot(LY)).normalize(); LX.crossVectors(LY, LZ);
        hip.parent.getWorldQuaternion(MQ).invert(); hip.quaternion.copy(MQ.multiply(qO).multiply(MQ2.setFromRotationMatrix(LM.makeBasis(LX, LY, LZ))));
        knee.rotation.set(Math.PI - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))), 0, 0);
        hip.updateMatrixWorld(true);
        ank.parent.getWorldQuaternion(MQ).invert(); ank.quaternion.copy(MQ.multiply(qO).multiply(MQ2.setFromEuler(ME.set(f.pitch, f.yaw, 0))));
      }
      O.updateMatrixWorld(true);
    }
    // the grip for this moment: {g, v, f, x} in the figure's frame, and p the tool's working end
    var LAG = 0.95;   // (55 degrees)
    function tabAt(tab, i, t) {
      var ts = tab.t, n = ts.length, j = tab.i || 0; t = t < ts[0] ? ts[0] : t > ts[n - 1] ? ts[n - 1] : t;
      if (j > n - 2 || ts[j] > t) j = 0; while (j < n - 2 && ts[j + 1] <= t) j++; tab.i = j;
      var y = tab.th[i]; return y[j] + (y[j + 1] - y[j]) * (t - ts[j]) / (ts[j + 1] - ts[j]);
    }
    function clipGrip(K2, O, B, P, imp, push) {
      var c = P ? P.c : [0, 0, 0], v = B.tv, f = B.tf, x, k;
      O.worldToLocal(K2.arm[0].root.getWorldPosition(V1));
      var LL = limbLen(K2.arm[0]), far = LL * 0.93, near = LL * 0.62, l = Math.hypot(B.rh[0], B.rh[1], B.rh[2]), s = l > far ? far / l : l < near ? near / l : 1, sld = P ? B.sl || 0 : 0;
      var g = [V1.x + B.rh[0] * s, V1.y + B.rh[1] * s + B.dy, V1.z + B.rh[2] * s], FR = !imp ? 1 : B.free == null ? (B.stuck > 0 ? 0 : 1) : B.free, ST = imp ? 1 - FR : 0;   /* (ST: how far the head is held where this body's stroke lands - eased in over the last moment, not at a stroke) */
      // (this body's own room: where its far arm could not pass before its chest the hands are held that much further out from the spine - the stroke's table)
      if (push > 0 && K2.r.torso) { O.worldToLocal(K2.r.torso.getWorldPosition(V3)); var px = g[0] - V3.x, pz = g[2] - V3.z, pl = Math.hypot(px, pz) || 1, pk = push * FR; g[0] += px / pl * pk; g[2] += pz / pl * pk; var gl = Math.hypot(g[0] - V1.x, g[1] - V1.y, g[2] - V1.z), gm = LL * 0.9; if (gl > gm) { var gk = 1 + (gm / gl - 1) * FR; g[0] = V1.x + (g[0] - V1.x) * gk; g[1] = V1.y + (g[1] - V1.y) * gk; g[2] = V1.z + (g[2] - V1.z) * gk; } }   /* (never to a straight arm) */
      // the haft turns with the arm that swings it: until the blow it trails this body's own forearm (the elbow where it hangs
      // easy, then where it is found to be) by LAG at least, on the side the swing comes from - a wrist cocks and lets go, it does not let the haft pass
      // through the forearm's line (there the hand would have to turn over)
      var wl = 0;   /* (off since 2026-12-23: held at LAG it steadied the wrist but bent the swing - the haft tipped up at the blow, the hands came in to the chest; see WEAK_SPOTS) */
      if (wl > 0) {
        var E0 = gripPole(V1, g, -1), cE = Math.cos(thR || 0), sE = Math.sin(thR || 0); E0.o = [E0.o[0] * cE + E0.w[0] * sE, E0.o[1] * cE + E0.w[1] * sE, E0.o[2] * cE + E0.w[2] * sE];   /* (the elbow where the stroke's table has it, once there is one) */
        var dS = Math.min(LL * 0.999, Math.hypot(g[0] - V1.x, g[1] - V1.y, g[2] - V1.z)), hE = Math.sqrt(Math.max(0, LL * LL / 4 - dS * dS / 4));
        var fa = norm([E0.a[0] * dS / 2 - E0.o[0] * hE, E0.a[1] * dS / 2 - E0.o[1] * hE, E0.a[2] * dS / 2 - E0.o[2] * hE]), ax = cross(B.tf, B.tv), lg = cross(ax, v);   /* (ax: the swing's axis as the clip has it; lg: the way the swing comes from) */
        var ld = lg[0] * fa[0] + lg[1] * fa[1] + lg[2] * fa[2], lp = norm([lg[0] - fa[0] * ld, lg[1] - fa[1] * ld, lg[2] - fa[2] * ld]);
        var an = Math.atan2(v[0] * lp[0] + v[1] * lp[1] + v[2] * lp[2], v[0] * fa[0] + v[1] * fa[1] + v[2] * fa[2]), kk = Math.min(1, Math.max(0, (LAG - an) / 0.3)) * wl; kk = kk * kk * (3 - 2 * kk);
        if (kk > 0) {
          var cL = Math.cos(LAG), sL = Math.sin(LAG);
          v = norm([v[0] + (fa[0] * cL + lp[0] * sL - v[0]) * kk, v[1] + (fa[1] * cL + lp[1] * sL - v[1]) * kk, v[2] + (fa[2] * cL + lp[2] * sL - v[2]) * kk]);
          f = norm(cross(v, ax));
        }
      }
      // (in the wood it lies as it struck)
      if (imp && ST > 0) { var st = ST; v = norm([v[0] + (imp.v[0] - v[0]) * st, v[1] + (imp.v[1] - v[1]) * st, v[2] + (imp.v[2] - v[2]) * st]); f = norm([f[0] + (imp.f[0] - f[0]) * st, f[1] + (imp.f[1] - f[1]) * st, f[2] + (imp.f[2] - f[2]) * st]); f = norm(cross(v, cross(f, v))); }
      x = cross(v, f);
      var off = [0, 0, 0]; for (k = 0; k < 3; k++) off[k] = (x[k] * c[0] + v[k] * c[1] + f[k] * c[2]) * WPM;
      if (imp && ST > 0) for (k = 0; k < 3; k++) g[k] += (imp.p[k] + (k === 1 ? B.dy : 0) - off[k] + v[k] * sld - g[k]) * ST;
      // (the second hand's place on the haft within that arm's reach: the grip comes to it)
      if (P && P.two) {
        O.worldToLocal(K2.arm[1].root.getWorldPosition(V2));
        var d2 = P.s2 * WPM * (P.ts || 1) - sld, dx = V2.x - (g[0] + v[0] * d2), dy = V2.y - (g[1] + v[1] * d2), dz = V2.z - (g[2] + v[2] * d2), dl = Math.hypot(dx, dy, dz), R2 = limbLen(K2.arm[1]) * 0.84;
        if (dl > R2 && FR > 0) { var m = (1 - R2 / dl) * FR; g[0] += dx * m; g[1] += dy * m; g[2] += dz * m; }
        /* (and that never draws the striking arm out straight: a little bend kept) */
        var gl2 = Math.hypot(g[0] - V1.x, g[1] - V1.y, g[2] - V1.z), gm2 = LL * 0.8; if (gl2 > gm2 && FR > 0) { var gk2 = 1 + (gm2 / gl2 - 1) * FR; g[0] = V1.x + (g[0] - V1.x) * gk2; g[1] = V1.y + (g[1] - V1.y) * gk2; g[2] = V1.z + (g[2] - V1.z) * gk2; }
      }
      var out = { g: g, v: [v[0], v[1], v[2]], f: [f[0], f[1], f[2]], x: x, sl: sld, p: [g[0] + off[0] - v[0] * sld, g[1] + off[1] - v[1] * sld, g[2] + off[2] - v[2] * sld] };
      out.e0 = gripPole(V1, g, -1); if (P && P.two) { out.l = [g[0] + v[0] * d2, g[1] + v[1] * d2, g[2] + v[2] * d2]; out.e1 = gripPole(V2, out.l, 1); }
      return out;
    }
    // ---- a clip of several strokes (motion3d's `takes`, tools/afk-motion/retake.py: v 2), one-handed or two, a strike, a loop or a cast.
    // The work stays where the trade's own keys put it (their contact: `at`'s p, v, a - so place(), a short hero's chest and the house's benches
    // are as they were) and the performer is brought to it: hips and feet moved over the ground (D) until his fist, as recorded at the impact,
    // is at that contact's grip, what is left of the height taken by the hands (and part by the knees). From there the fist goes as recorded.
    var TV = new T.Vector3(), KEPT = {};
    // (the elbows' tables are kept for the session, by body, clip and tool: the same hero at the same work again needs no new ones)
    function tabsOf(K2, C, P, ik) {
      var k = [K2.bodyKey || ik, C.name, P ? [P.name, P.c, P.s2, P.ts].join() : '-', K2.off ? K2.off.ts : 0, K2.sz].join('|'), l = KEPT[k] || (KEPT[k] = []);
      l.forEach(function (t) { if (t) t.k = ik; }); return l;
    }
    function takeKit(K2, S, C, O, P, M) {
      var ik = C.name + ':' + (P ? P.name + ':' + P.c[1].toFixed(4) : '-') + ':' + (K2.bodyN || 0);
      if (M.imp && M.imp.k === ik) return;
      var kk = fullKey(S, S.kind === 'loop' ? S.track[0][1] : S.at || S.contact || S.track[0][1], K2.sz, S.clipAt), I = gripOf(kk, P) || { g: [0, 0, 0], v: [0, 0, 1], f: [0, -1, 0], x: [1, 0, 0] };
      if (S.stir) { ik += S.stir.key + (K2.off ? K2.off.ts : 0); if (M.imp && M.imp.k === ik) return; kk = fullKey(S, S.stir.key, K2.sz); I = stirGrip(S, kk, K2, P); }
      I.p = S.stir ? I.p : kk.p || I.g; I.k = ik; M.bite = S.bite || null; I.way = S.clipAt && S.clipAt.way ? norm(S.clipAt.way) : I.v; M.imp = I; M.tab = null; M.job = null; M.fine = null; M.tabs = tabsOf(K2, C, P, ik); if (M.tabs[0]) K2.tk = 0; M.ti = 0; M.D = [0, 0, 0]; M.dy = 0; M.corr = [];
      if (C.free) return;
      var b0 = takeBody(K2, O, C.takes[0], 0, M, 0); if (b0.tp) I.g = stirFist(b0, I.p, P);
      var n0 = natFist(K2, O, b0), h = I.g[1] - n0[1], sink = Math.max(-0.045, Math.min(0, h * 0.5));
      M.D = [I.g[0] - n0[0], sink, I.g[2] - n0[2]]; M.dy = h - sink;
    }
    // (stirring, a trade's `stir`: { key: the key of the pot's hand, at: where in the pot's own art the middle of the tool's way is }: the working end goes
    // round in the pot as the clip's tp has it, whatever the body; the handle leans as tv has it, the fist is at its other end)
    function stirGrip(S, kk, K2, P) {
      var Q = K2.off, L = gripOf(kk, Q || { c: [0, 0, 0] }, 'l'), at = S.stir.at, s = WPM * (Q ? Q.ts : 1), p = [0, 1, 2].map(function (k) { return L.g[k] + (L.x[k] * at[0] + L.v[k] * at[1] + L.f[k] * at[2]) * s; });
      var I = gripOf({ p: p, v: kk.v, a: kk.a }, P); I.p = p; return I;
    }
    function stirFist(B, p, P) {
      var c = P ? P.c : [0, 0, 0], v = B.tv, f = B.tf, x = cross(v, f), s = WPM * (P && P.ts || 1);
      return [0, 1, 2].map(function (k) { return p[k] + B.tp[k] * s - (x[k] * c[0] + v[k] * c[1] + f[k] * c[2]) * WPM; });
    }
    function takeBody(K2, O, C, t, M, life) {
      var B = window.AFKMotion.body(C, t, M, null, life, MO), D = M.D;
      B.hip[0] += D[0]; B.hip[1] += D[1]; B.hip[2] += D[2]; B.foot.forEach(function (f) { f.x += D[0]; f.z += D[2]; });
      clipBody(K2, O, B); return B;
    }
    function natFist(K2, O, B) { O.worldToLocal(K2.arm[0].root.getWorldPosition(TV)); return [TV.x + B.rh[0], TV.y + B.rh[1], TV.z + B.rh[2]]; }
    function takePose(K2, C, t, O, P, M, life, push) {
      var B = takeBody(K2, O, C, t, M, life), I = M.imp, i = C.i, g = natFist(K2, O, B), v = B.tv, f = B.tf, k, w;
      if (!C.free && !M.corr[i]) {   // (what this body's shoulders are off the performer's at this stroke's impact, eased out before it)
        var B0 = takeBody(K2, O, C, 0, M, 0), n0 = natFist(K2, O, B0); M.corr[i] = [I.g[0] - n0[0], I.g[1] - n0[1] - M.dy, I.g[2] - n0[2]];
        if (C.kind === 'loop') M.corr[i].s = n0;
        B = takeBody(K2, O, C, t, M, life); g = natFist(K2, O, B); v = B.tv; f = B.tf;
      }
      if (B.tp) g = stirFist(B, I.p, P);
      else if (C.kind === 'loop') {   // (a saw in its kerf: the fist's way along the handle's own line, the line where the work has it)
        var n1 = M.corr[i].s, W1 = I.way, s = (g[0] - n1[0]) * W1[0] + (g[1] - n1[1]) * W1[1] + (g[2] - n1[2]) * W1[2]; v = I.v; f = I.f; g = [I.g[0] + W1[0] * s, I.g[1] + W1[1] * s, I.g[2] + W1[2] * s];
      } else if (!C.free) {
        w = t < 0 ? smooth01((t + 0.3) / 0.3) : C.ease ? 1 - smooth01(t / C.ease) : 1; for (k = 0; k < 3; k++) g[k] += M.corr[i][k] * w; g[1] += M.dy;   // (ease: a cut that is drawn on and not planted: the correction eased out again before the next stroke)
        if (C.plant) { w = t >= 0 ? 1 : 1 - smooth01((t - C.first) / C.plant); for (k = 0; k < 3; k++) g[k] += (I.g[k] - g[k]) * w; }
        w = t < 0 ? smooth01((t + 0.05) / 0.05) : 1 - smooth01((t - (C.stick || 0)) / 0.1); v = norm(lerpA(v, I.v, w)); f = norm(lerpA(f, I.f, w)); f = norm(cross(v, cross(f, v)));
      } else if (M.twitch) { v = norm([v[0], v[1] + M.twitch, v[2]]); f = norm(cross(v, cross(f, v))); }
      var x = cross(v, f), out = { g: g, v: [v[0], v[1], v[2]], f: [f[0], f[1], f[2]], x: x, sl: 0, rest: 0 }, two = P && P.two, d2 = two ? P.s2 * WPM * (P.ts || 1) : 0, SH = [], LL = [], far = K2.sz < 0.9 ? 0.76 : 0.85, h, fr = C.free ? 1 : C.kind === 'loop' ? 0 : (t < 0 ? 1 - smooth01((t + 0.15) / 0.15) : C.plant ? 0 : smooth01((t - Math.max(0, C.last - 0.45)) / Math.min(0.45, Math.max(0.05, C.last)))) * (C.plant ? smooth01((t - C.first) / C.plant) : 1);
      for (k = 0; k < 2; k++) { O.worldToLocal(K2.arm[k].root.getWorldPosition(TV)); SH.push([TV.x, TV.y, TV.z]); LL.push(limbLen(K2.arm[k])); }
      if (push > 0) { w = smooth01((g[1] - SH[0][1] + 0.05) / 0.12); var px = (g[0] - (SH[0][0] + SH[1][0]) / 2) * 3; px = Math.max(-0.6, Math.min(0.6, px)); g[0] += px * (1 - w) * push * fr; g[1] += 0.6 * w * push * fr; g[2] += push * fr; }   // (this body's own room: the hands further out before it, or over its head)
      if (two) out.l = [g[0] + v[0] * d2, g[1] + v[1] * d2, g[2] + v[2] * d2];
      // (the body comes to work out of an arm's reach, and draws back from what is too near: the hips carried over the planted feet)
      var Lz = [0, 0, 0], ml = out.l || (M.leftAt ? M.leftAt(t) : M.left), need = [[K2.arm[0], g, far - 0.01], ml ? [K2.arm[1], ml, far - 0.01] : null];
      need.forEach(function (q) { if (q) { O.worldToLocal(q[0].root.getWorldPosition(TV)); q[3] = [TV.x, TV.y, TV.z]; q[4] = limbLen(q[0]); } });
      for (var it = 0; it < 8; it++) need.forEach(function (q) {
        if (!q) return; var e = [q[1][0] - q[3][0] - Lz[0], q[1][1] - q[3][1] - Lz[1], q[1][2] - q[3][2] - Lz[2]], l = Math.hypot(e[0], e[1], e[2]) || 1, ex = l > q[4] * q[2] ? l - q[4] * q[2] : l < q[4] * 0.36 ? l - q[4] * 0.36 : 0;
        for (var c = 0; c < 3; c++) Lz[c] += e[c] / l * ex; Lz[1] = Math.max(-0.1, Math.min(0.01, Lz[1]));
      });
      var LM = C.free ? 0.03 : C.kind === 'loop' ? 0.12 : 0.12 - (C.plant ? 0.09 : 0.05) * fr; if (Lz[0] || Lz[1] || Lz[2]) { for (k = 0; k < 3; k++) { Lz[k] = Math.max(-LM, Math.min(LM, Lz[k])); B.hip[k] += Lz[k]; } clipBody(K2, O, B); }
      M.lz = Lz;
      // (legs too short for where the hips are now let them down - here, before the reach is settled: let down afterwards, the arms were stretched past what the table knew and flew over straight)
      for (k = 0; k < 3; k++) { clipFeet(K2, O, B); var low = Math.min(0.08, Math.max(K2.legs[0].ch.err, K2.legs[1].ch.err) - 0.0005); if (low <= 0) break; B.hip[1] -= low; clipBody(K2, O, B); }
      // (no arm is locked straight or folded shut: the tool drawn in or let out by what is still wanting, until both have their bend)
      for (h = 0; h < 2; h++) { O.worldToLocal(K2.arm[h].root.getWorldPosition(TV)); SH[h] = [TV.x, TV.y, TV.z]; }
      if (!C.free && C.kind !== 'loop') far += Math.max(0, 0.9 - far) * (1 - fr);   // (at the blow itself an arm reaches out further rather than strike short of the place)
      for (k = 0; k < 8; k++) for (h = 0; h < (two ? 2 : 1); h++) {
        var q0 = h ? d2 : 0, e0 = [g[0] + v[0] * q0 - SH[h][0], g[1] + v[1] * q0 - SH[h][1], g[2] + v[2] * q0 - SH[h][2]], l0 = Math.hypot(e0[0], e0[1], e0[2]) || 1, ex0 = l0 > LL[h] * far ? LL[h] * far - l0 : l0 < LL[h] * 0.45 ? (LL[h] * 0.45 - l0) * fr : 0;
        for (var c0 = 0; c0 < 3; c0++) g[c0] += e0[c0] / l0 * ex0;
      }
      if (two) out.l = [g[0] + v[0] * d2, g[1] + v[1] * d2, g[2] + v[2] * d2];
      // (a wrist cocks a handle no nearer to its forearm's line than it bends: this body's own forearms, away from the work, turn the tool that much - nothing where the performer's angle fits)
      if (C.plant && fr > 0) {
        var up1 = 0, dn1 = 0;
        for (h = 0; h < (two ? 2 : 1); h++) {
          var hp = h ? out.l : g, E1 = takePole(V1.fromArray(SH[h]), hp, h ? 1 : -1, h ? B.le : B.re), dl = Math.min(0.99 * LL[h], Math.hypot(hp[0] - SH[h][0], hp[1] - SH[h][1], hp[2] - SH[h][2])), lu = LL[h] * 0.5, lf = LL[h] * 0.5, al = (dl * dl + lu * lu - lf * lf) / (2 * dl), hh = Math.sqrt(Math.max(0, lu * lu - al * al)), F = [0, 1, 2].map(function (q) { return hp[q] - (SH[h][q] + E1.a[q] * al + E1.o[q] * hh); }), fx = F[0] * x[0] + F[1] * x[1] + F[2] * x[2], Fp = norm([F[0] - x[0] * fx, F[1] - x[1] * fx, F[2] - x[2] * fx]), cr = cross(Fp, v), an = -Math.atan2(cr[0] * x[0] + cr[1] * x[1] + cr[2] * x[2], Fp[0] * v[0] + Fp[1] * v[1] + Fp[2] * v[2]);
          if (an > -2) { up1 = Math.max(up1, CLO - an); dn1 = Math.max(dn1, an - CHI); }
        }
        var tr1 = (up1 - dn1) * fr; if (tr1) { var c1 = Math.cos(tr1), s1 = Math.sin(tr1), v1 = [0, 1, 2].map(function (q) { return v[q] * c1 - f[q] * s1; }), f1 = [0, 1, 2].map(function (q) { return f[q] * c1 + v[q] * s1; }); v = out.v = norm(v1); f = out.f = norm(f1); if (two) out.l = [g[0] + v[0] * d2, g[1] + v[1] * d2, g[2] + v[2] * d2]; }
      }
      if (M.bite && P && window.AFKMine) { var gz = g[2]; biteIn(K2, C, t, out, v, f, x, P, M, d2); g = out.g; if (g[2] < gz) { B.hip[2] += (g[2] - gz) * 0.4; clipBody(K2, O, B); for (k = 0; k < 3; k++) { clipFeet(K2, O, B); var lw = Math.min(0.08, Math.max(K2.legs[0].ch.err, K2.legs[1].ch.err) - 0.0005); if (lw <= 0) break; B.hip[1] -= lw; clipBody(K2, O, B); } } }   // (hands held back toward the body: it gives way with them)
      // the elbows: on the side the performer had them
      O.worldToLocal(K2.arm[0].root.getWorldPosition(V1)); out.e0 = takePole(V1, g, -1, B.re);
      if (two) { O.worldToLocal(K2.arm[1].root.getWorldPosition(V2)); out.e1 = takePole(V2, out.l, 1, B.le); }
      return out;
    }
    // the pick in the rock (a trade's `bite`): the recorded blow goes on after it has landed and lifts the haft before it draws it back, which carried the head
    // up to 12 cm into the face. From the impact the working end is held where it struck, then let go while the head may be no deeper than `deep` metres,
    // less and less until it is out: the hands (both, with the haft as it lies) give way to the side the rock faces. Nothing before the blow, nothing once the head is clear
    var biteRot = 1.2, BN = null, BP = [];
    function biteIn(K2, C, t, out, v, f, x, P, M, d2) {
      var q = M.bite, s = t >= 0 ? t : t < C.first * 0.4 ? t - C.first + C.last : -1, I = M.imp, c = P.c, k, h; if (s < 0 || s > 0.75) return;
      var g = out.g, cs = Math.cos(biteRot), sn = Math.sin(biteRot), SX = window.AFKMine.skin, az = window.AFKMine.AT.z, ax = SX(I.p[1], az), w = 1 - smooth01((s - q.hold) / q.out), ts = P.ts || 1, y1 = P.box[4], z1 = P.box[5];
      if (!BN) BN = window.AFKMine.facing();
      var d = [0, 1, 2].map(function (a) { return (I.p[a] - g[a] - (x[a] * c[0] + v[a] * c[1] + f[a] * c[2]) * WPM) * w; });
      // (points of the head: its end, along the tine, the eye, the upper tine)
      var H = [[y1 - 0.023, z1], [y1 - 0.012, z1 * 0.8], [y1 - 0.004, z1 * 0.5], [y1, z1 * 0.2], [y1, -z1 * 0.3], [y1 - 0.023, -z1]], al = (q.deep * (1 - 0.8 * smooth01((s - q.hold) / 0.3)) + 0.002) * WPM, most = -1, e = 0.006 * WPM;
      for (h = 0; h < H.length; h++) {
        for (k = 0; k < 3; k++) BP[k] = g[k] + d[k] + (v[k] * H[h][0] + f[k] * H[h][1]) * ts * WPM - I.p[k];
        most = Math.max(most, (ax + BP[0] * cs + BP[2] * sn - SX(I.p[1] + BP[1], az - BP[0] * sn + BP[2] * cs)) * BN[0] - al);
      }
      var o = (most > 40 * e ? most : e * Math.log(1 + Math.exp(most / e))) * smooth01(s / 0.05) * (1 - smooth01((s - 0.5) / 0.25));   // (a soft edge: no sudden stop)
      d[0] += o * (BN[0] * cs - BN[2] * sn) * -1; d[1] += o * -BN[1]; d[2] += o * -(BN[0] * sn + BN[2] * cs);
      for (k = 0; k < 3; k++) g[k] += d[k];
      if (out.l) out.l = [g[0] + v[0] * d2, g[1] + v[1] * d2, g[2] + v[2] * d2];
    }
    var CLO = 0.5, CHI = 1.75;   // (the least and the most a handle is cocked over the forearm's line)
    // (a row of values over uneven moments smoothed by time, a bell sg seconds wide; its two ends, one pose, kept)
    function evenly(ts, y, sg) {
      var n = ts.length, o = new Float64Array(n), a = ts[0], b = ts[n - 1], val = function (t) { t = t < a ? a : t > b ? b : t; for (var j = 0; j < n - 2 && ts[j + 1] < t; j++) ; return y[j] + (y[j + 1] - y[j]) * (t - ts[j]) / (ts[j + 1] - ts[j]); };
      for (var i = 0; i < n; i++) { var s = 0, w = 0, r = Math.min(1, (ts[i] - a) / (2 * sg), (b - ts[i]) / (2 * sg)); for (var k = -8; k <= 8; k++) { var g = Math.exp(-k * k / 18); s += g * val(ts[i] + k * sg / 3 * r); w += g; } o[i] = s / w; }
      o[0] = y[0]; o[n - 1] = y[n - 1]; return o;
    }
    function smooth01(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
    function takePole(Sh, h, side, el) {
      var a = norm([h[0] - Sh.x, h[1] - Sh.y, h[2] - Sh.z]), hi = smooth01((a[1] + 0.35) / 0.7), E = { o: [side * (0.55 + 0.45 * hi), -1 + hi, -0.35 + 0.75 * hi] }, eo = E.o[0] * a[0] + E.o[1] * a[1] + E.o[2] * a[2];   // (the easy side: hanging out and down, of a raised arm out and forward)
      E.o = norm([E.o[0] - a[0] * eo, E.o[1] - a[1] * eo, E.o[2] - a[2] * eo]);
      var d = el[0] * a[0] + el[1] * a[1] + el[2] * a[2], o = [el[0] - a[0] * d, el[1] - a[1] * d, el[2] - a[2] * d], l = Math.hypot(o[0], o[1], o[2]), w = smooth01((l - 0.12) / 0.25);   // (a straight arm says nothing: the easy side)
      o = norm(lerpA(E.o, l > 1e-4 ? [o[0] / l, o[1] / l, o[2] / l] : E.o, w)); return { a: a, o: o, w: cross(a, o) };
    }
    // the figure follows the game's clock. That clock leaps: a frame that took long, an action that ends on its last stroke or is cut short. The
    // figure never leaps with it (an arm whipped 80 to 130 degrees a frame): it goes the same way through the stroke, faster where the arms are slow
    // (up to 4 times), at the stroke's own pace in the blow (tab.sp, each stretch's quickest joint: at most FAST degrees a 1/60 s). Late for a
    // whole blow it waits in the ready stance for the next one. A clock set back on the way up: back down the same way
    var FAST = 40;
    function follow(tab, C, kt, tp, dt, back) {
      var F = C.first, L = C.last, tg = kt.t, rn = kt.rn || 1, e = 1e-3, ready = tp >= L - e || tp <= F + e;
      if (ready) { if (tg > -0.15 && tg < L - e && tg - F > 2 * rn * dt) { kt.t = tp; return; } if (tp >= L - e && tg < tp) tp = F; }
      if (tg >= tp && tg - tp <= rn * dt * 1.05 + e) return;
      var up = tg >= tp || tp >= 0, end = tg >= tp ? tg : up ? L : tg, least = up ? rn : Math.max(1, (tp - tg) / (back || 0.12)), ts = tab.t, n = ts.length, left = dt, t = tp, j = 0, v, to;
      while (j < n - 2 && ts[j + 1] <= t) j++;
      for (var q = 0; q < 2 * n && left > 1e-6; q++) {
        v = Math.min(4, tab.sp ? FAST / Math.max(1, tab.sp[j]) : 1); v = up ? Math.max(rn, v) : Math.max(1, Math.min(least, v));
        to = up ? Math.min(end, ts[j + 1]) : Math.max(end, ts[j]); if (up && j >= n - 2) to = end;
        if (Math.abs(to - t) >= v * left) { t += (up ? 1 : -1) * v * left; break; }
        left -= Math.abs(to - t) / v; t = to; if (t === end) break; j += up ? 1 : -1; if (j < 0 || j > n - 2) { t = end; break; }
      }
      kt.t = t;
    }
    // (which stroke comes next: the takes in turn, of those whose elbows are worked out)
    function takeNext(M, C, hands) { for (var q = 1; q <= C.takes.length; q++) { var j = (M.ti + q) % C.takes.length; if (!hands || M.tabs[j]) return j; } return M.ti; }

    // an elbow's place for a hand on the haft: the line from the shoulder to the fist, and beside it the side an easy elbow hangs
    // (down, out and a little back)
    function gripPole(S, h, side) {
      var a = norm([h[0] - S.x, h[1] - S.y, h[2] - S.z]), o = [side * 0.55, -1, -0.35], od = o[0] * a[0] + o[1] * a[1] + o[2] * a[2];
      o = norm([o[0] - a[0] * od, o[1] - a[1] * od, o[2] - a[2] * od]);
      return { a: a, o: o, w: cross(a, o) };
    }
    // the hand put on the haft with the elbow chosen on purpose: swung round the shoulder-to-fist line to where the forearm rolls and
    // the wrist bends least (the roll counts most: it wrings the forearm), near the easy side; sought over the whole swing every frame,
    // so it is the same at the same moment of every stroke
    var ROLL = 9, PK = [-1.5, -1.125, -0.75, -0.375, 0, 0.375, 0.75, 1.125, 1.5], PE = [];
    // ---- the arms kept out of the body: the trunk and the head measured once a body (its own skin as bound, in the chest bone's frame:
    // slices up the spine, each an ellipse - half the width between the shoulder joints less an arm, the skin's own front and back),
    // then points down each upper arm (from a third of the way) and forearm, with the arm's thickness, tried against them
    var CV = new T.Vector3(), CS = new T.Vector3(), CE = new T.Vector3(), CW = new T.Vector3(), CM = new T.Matrix4(), CLR = null;
    function bodyFit(fig, r) {
      var B = fig && fig.afkBody; if (!B || !B.mesh || !B.mesh.skeleton) return null; if (B.fit !== undefined) return B.fit;
      B.fit = null;
      var m = B.mesh, sk = m.skeleton, ix = {}, i, k; sk.bones.forEach(function (b, j) { ix[b.name] = j; });
      var ti = ix['afkBody:torsoIn'], hi = ix['afkBody:hips'], s0 = ix['afkBody:sh-1'], s1 = ix['afkBody:sh1']; if (ti == null || hi == null || s0 == null || s1 == null) return null;
      var at = function (j) { return new T.Vector3().applyMatrix4(CM.copy(sk.boneInverses[j]).invert()).applyMatrix4(sk.boneInverses[ti]); };
      var a0 = at(s0), a1 = at(s1), hp = at(hi), sx = (Math.abs(a0.x) + Math.abs(a1.x)) / 2, top = (a0.y + a1.y) / 2 + sx * 0.25, bot = hp.y, N = 8, sl = [];
      if (!(sx > 0) || !(top > bot)) return null;
      for (k = 0; k < N; k++) sl.push([Infinity, -Infinity]);
      var M = new T.Matrix4().multiplyMatrices(sk.boneInverses[ti], m.bindMatrix), pa = m.geometry.attributes.position, wid = sx * 0.74;
      for (i = 0; i < pa.count; i++) {
        CV.fromBufferAttribute(pa, i).applyMatrix4(M); if (Math.abs(CV.x) > wid || CV.y < bot || CV.y > top) continue;
        k = Math.min(N - 1, Math.floor((CV.y - bot) / (top - bot) * N)); if (CV.z < sl[k][0]) sl[k][0] = CV.z; if (CV.z > sl[k][1]) sl[k][1] = CV.z;
      }
      for (k = 0; k < N; k++) if (sl[k][0] === Infinity) return null;
      B.fit = { bone: sk.bones[ti], bot: bot, top: top, n: N, sl: sl, a: wid, rU: sx * 0.26, rF: sx * 0.2, head: r.head && r.afkHeadBox ? { o: r.head, b: r.afkHeadBox } : null };
      return B.fit;
    }
    // how deep a point with its thickness lies in the trunk (the chest bone's frame; 0: clear)
    function inTrunk(F, p, rr) {
      if (p.y < F.bot - rr || p.y > F.top) return 0;
      var u = Math.max(0, Math.min(F.n - 1.001, (p.y - F.bot) / (F.top - F.bot) * F.n - 0.5)), k = Math.floor(u), f = u - k, A = F.sl[k], Bq = F.sl[Math.min(F.n - 1, k + 1)];
      var z0 = A[0] + (Bq[0] - A[0]) * f, z1 = A[1] + (Bq[1] - A[1]) * f, zc = (z0 + z1) / 2, b = (z1 - z0) / 2, x = p.x, z = p.z - zc, d = Math.hypot(x / F.a, z / b);
      if (d < 1e-4) return Math.min(F.a, b) + rr;
      return Math.max(0, rr - Math.hypot(x, z) * (1 - 1 / d));
    }
    function inHead(F, p, rr) {   // (the head joint's frame; its box as an egg, a little within)
      var b = F.head.b, hx = (b[3] - b[0]) * 0.42, hy = (b[4] - b[1]) * 0.45, hz = (b[5] - b[2]) * 0.42, x = p.x - (b[0] + b[3]) / 2, y = p.y - (b[1] + b[4]) / 2, z = p.z - (b[2] + b[5]) / 2, d = Math.hypot(x / hx, y / hy, z / hz);
      if (d < 1e-4) return Math.min(hx, hz) + rr;
      return Math.max(0, rr - Math.hypot(x, y, z) * (1 - 1 / d));
    }
    // the deepest of one arm's points in the trunk or the head, world units (1.5 cm is 0.0074)
    var CQ = new T.Vector3(), CU = [1 / 3, 0.55, 0.78, 1], CFo = [0.25, 0.5, 0.75, 0.95];
    function armIn(F, A) {
      if (!F) return 0;
      A.sh.getWorldPosition(CS); A.el.getWorldPosition(CE); A.hand.getWorldPosition(CW);
      F.bone.updateWorldMatrix(true, false); CM.copy(F.bone.matrixWorld).invert(); var sc = Math.cbrt(Math.abs(F.bone.matrixWorld.determinant())), worst = 0, k, d;
      for (k = 0; k < 4; k++) { d = inTrunk(F, CQ.copy(CS).lerp(CE, CU[k]).applyMatrix4(CM), F.rU) * sc; if (d > worst) worst = d; d = inTrunk(F, CQ.copy(CE).lerp(CW, CFo[k]).applyMatrix4(CM), F.rF) * sc; if (d > worst) worst = d; }
      if (F.head) {
        F.head.o.updateWorldMatrix(true, false); var MH = F.head.o.matrixWorld, sh = Math.cbrt(Math.abs(MH.determinant())), rh = F.rF * sc / sh; CM.copy(MH).invert();
        for (k = 0; k < 4; k++) { d = inHead(F, CQ.copy(CE).lerp(CW, CFo[k]).applyMatrix4(CM), rh) * sh; if (d > worst) worst = d; }
      }
      return worst;
    }
    function poleCost(Hd, O, A, i, at, dir, E, th, thumb, was, share, roll) {
      var c = Math.cos(th), sn = Math.sin(th), err = Hd.put(O, A, i, at, dir, [E.a[0] * 0.5 + E.o[0] * c + E.w[0] * sn, E.a[1] * 0.5 + E.o[1] * c + E.w[1] * sn, E.a[2] * 0.5 + E.o[2] * c + E.w[2] * sn], thumb, share == null ? true : share, roll);
      var q = A.hand.quaternion, mr = Hd.mid ? Hd.mid(i) : 0, tw, bd = 2 * Math.acos(Math.min(1, Math.hypot(q.y, q.w)));
      var of = Math.acos(Math.max(-1, Math.min(1, Hd.line(i, V3).dot(dir) * (thumb || 1)))); PE[0] = err; PE[3] = of; PE[1] = 2 * Math.atan2(q.w < 0 ? -q.y : q.y, Math.abs(q.w)) - mr; if (mr) PE[1] = Math.atan2(Math.sin(PE[1]), Math.cos(PE[1])); tw = Math.abs(PE[1]);   /* (the forearm's roll, from where the thumb looks ahead) */ PE[2] = bd; var deep = CLR ? armIn(CLR, A) : 0; PE[4] = deep; return (deep > 0.002 ? 600 * (deep - 0.002) + 2 : 0) + (was == null ? 0 : 0.6 * (PE[1] - was) * (PE[1] - was)) + 3 * of * of + ((i ? -PE[1] : PE[1]) > 0.3 ? 3 * tw * tw : 0) + tw * tw + 0.5 * bd * bd + 0.12 * th * th + 3000 * Math.max(0, err - 0.003) + (tw > 1.3 ? 6 * (tw - 1.3) * (tw - 1.3) : 0);
    }
    // the elbows of the whole stroke, worked out once a body and tool: at each of the clip's keys every place of the elbow is
    // tried, then one path is chosen through them (the least wrung and bent, the fist on its place first, the elbow moving little
    // from key to key and back where it began: the stroke loops) - no seeking while it plays, and every stroke the same
    var TK = []; for (var tk0 = -3; tk0 <= 3.001; tk0 += 0.25) TK.push(tk0);
    // (tab0: the first stroke's table - a clip of several strokes: this one begins and ends as that one does)
    // (a first table of fewer keys, soon ready: the full one takes its place at a later stroke's beginning)
    function thinned(t) { var o = [t[0]]; for (var i = 1; i < t.length - 1; i++) if (Math.abs(t[i]) < 1e-6 || t[i] - o[o.length - 1] >= (t[i] > -0.4 && t[i] < 0.12 ? 0.045 : 0.1)) o.push(t[i]); o.push(t[t.length - 1]); return o; }
    function* clipTable(K2, C, O, P, M, Hd, qO, thumb, was, fit, tab0, thin) {
      qO = qO.clone();   /* (asked again after every pause: the figure may be turned to its work while the table is made, and a table for the old way had the arms through the body) */
      // (each key's arms are sought from the key's before: put back as they were after every pause, the figure played on meanwhile; begun from one and the same pose)
      var J9 = [K2.r.arms[0].sh, K2.r.arms[0].el, K2.r.arms[0].hand, K2.r.arms[1].sh, K2.r.arms[1].el, K2.r.arms[1].hand], S9 = J9.map(function (o9, i9) { return new T.Quaternion(i9 % 3 === 1 ? -Math.sin(0.4) : 0, 0, 0, i9 % 3 === 1 ? Math.cos(0.4) : 1); });
      var pause = function (on) { if (!on) O.getWorldQuaternion(qO); J9.forEach(function (o9, i9) { if (on) S9[i9].copy(o9.quaternion); else o9.quaternion.copy(S9[i9]); }); }; pause(0);
      var poseAt = C.v === 2 ? function (t, push) { return takePose(K2, C, t, O, P, M, 0, push); } : function (t, push) { var B = window.AFKMotion.body(C, t, M, null, 0, MO); clipBody(K2, O, B); return clipGrip(K2, O, B, P, M.imp, push); };
      /* (worked in slices: update() runs it a few milliseconds a frame and sets CLR, the trunk to keep the arms out of, while it does) */
      var AM = window.AFKMotion, r = K2.r, ts = thin ? thinned(C.t) : C.t, n = ts.length, m = TK.length, cs = [[], []], rl = [[], []], j, k, h, a, b;
      var at = new T.Vector3(), dir = new T.Vector3();
      // first, where the far arm has no way before the chest at any elbow: the hands further out from the spine there, as little as clears it
      var PU = new Float64Array(n), PS = [0, 0.012, 0.025, 0.04, 0.055, 0.075, 0.1, 0.13];
      if (CLR && P && (P.two && Hd.has(1) || C.v === 2)) {
        for (j = 0; j < n; j++) { pause(1); yield; pause(0);
          var bestD = Infinity;
          for (var pi = 0; pi < PS.length; pi++) {
            var G0 = poseAt(ts[j], PS[pi]); if (C.v !== 2 && !G0.e1) break;
            dir.fromArray(G0.v).applyQuaternion(qO); if (G0.e1) { at.fromArray(G0.l); O.localToWorld(at); }
            var bc0 = Infinity, bd0 = 0, bd1 = 0; if (G0.e1) for (k = 0; k < m; k += 2) { var c0 = poleCost(Hd, O, r.arms[1], 1, at, dir, G0.e1, TK[k], null); if (c0 < bc0) { bc0 = c0; bd0 = PE[4]; } }
            if (C.v === 2) { at.fromArray(G0.g); O.localToWorld(at); bc0 = Infinity; for (k = 0; k < m; k += 2) { c0 = poleCost(Hd, O, r.arms[0], 0, at, dir, G0.e0, TK[k], thumb); if (c0 < bc0) { bc0 = c0; bd1 = PE[4]; } } bd0 = Math.max(bd0, bd1); }
            if (bd0 < bestD - 0.001) { bestD = bd0; PU[j] = PS[pi]; }
            if (bd0 <= 0.0015) break;
          }
        }
        var p1 = PU.slice(); for (j = 0; j < n; j++) PU[j] = 1.2 * Math.max(p1[Math.max(0, j - 2)], p1[Math.max(0, j - 1)], p1[j], p1[Math.min(n - 1, j + 1)], p1[Math.min(n - 1, j + 2)]);
        for (k = 0; k < 2; k++) { p1 = PU.slice(); for (j = 1; j < n - 1; j++) PU[j] = 0.25 * p1[j - 1] + 0.5 * p1[j] + 0.25 * p1[j + 1]; }
        PU[n - 1] = PU[0] = Math.min(PU[0], PU[n - 1]); if (C.v === 2) PU[0] = PU[n - 1] = 0;
      }
      for (j = 0; j < n; j++) { pause(1); yield; pause(0);
        var G = poseAt(ts[j], PU[j]);
        dir.fromArray(G.v).applyQuaternion(qO);
        for (h = 0; h < 2; h++) {
          var E = h ? G.e1 : G.e0, c = new Float64Array(m), q = new Float64Array(m); cs[h].push(c); rl[h].push(q); if (!E || !Hd.has(h)) continue;
          at.fromArray(h ? G.l : G.g); O.localToWorld(at);
          for (k = 0; k < m; k++) { if (C.v === 2 && Math.abs(TK[k]) > 1.8) { c[k] = 1e3; continue; } c[k] = poleCost(Hd, O, r.arms[h], h, at, dir, E, TK[k], h ? null : thumb) + (C.v === 2 ? 1.5 * TK[k] * TK[k] : 0); q[k] = PE[1]; }
        }
      }
      var tab = { t: ts, th: [new Float64Array(n), new Float64Array(n), PU] };   // (th[2]: the right elbow the haft was set by)
      for (h = 0; h < 2; h++) {
        var best = Infinity, path = null; if (!cs[h].some(function (c) { return c[0] || c[1]; })) continue;   // (that hand is not on the tool)
        for (var s0 = 0; s0 < m; s0++) { if (tab0 && Math.abs(TK[s0] - tab0.th[h][0]) > 1e-6) continue; if (s0 % 5 === 0) { pause(1); yield; pause(0); }   // (each place to begin and end at)
          var D = new Float64Array(m).fill(Infinity), back = []; D[s0] = cs[h][0][s0];
          for (j = 1; j < n; j++) {
            var D2 = new Float64Array(m), bk = new Int8Array(m), dtk = Math.max(0.012, ts[j] - ts[j - 1]), lam = 0.012 / (dtk * dtk);   // (a turn in a short while costs more)
            for (b = 0; b < m; b++) {
              var bc = Infinity, bi = 0;
              for (a = 0; a < m; a++) { if (D[a] === Infinity) continue; var dth = TK[b] - TK[a], dr = rl[h][j][b] - rl[h][j - 1][a], cc = D[a] + lam * dth * dth + 2.5 * dr * dr; if (cc < bc) { bc = cc; bi = a; } }
              D2[b] = bc + cs[h][j][b]; bk[b] = bi;
            }
            D = D2; back.push(bk);
          }
          if (D[s0] < best) { best = D[s0]; path = [s0]; for (j = n - 2, b = s0; j >= 0; j--) { b = back[j][b]; path.unshift(b); } }
        }
        for (j = 0; j < n; j++) tab.th[h][j] = TK[path[j]];
        if (C.v === 2) { tab.th[h] = evenly(ts, tab.th[h], 0.045); continue; }
        // (smoothed once: the steps of the grid taken out)
        var sm = tab.th[h].slice(); for (j = 1; j < n - 1; j++) tab.th[h][j] = 0.25 * sm[j - 1] + 0.5 * sm[j] + 0.25 * sm[j + 1];
      }
      // and how much of its turn to the haft each hand takes at each key: all of it, or as much as still leaves the fist on its
      // place (a wrist at the end of its bend lets the haft lie a little aslant in the fist, it does not let go)
      // the forearm's roll through the stroke, one unbroken looped path (body3d's own way takes the angle of the haft about the forearm
      // afresh each frame: where the haft passes the forearm's line that angle leaps, and the hand turned over in one frame): the roll
      // the haft asks at each key, followed from the blow both ways on the nearest branch, held where the haft lies near the forearm's
      // line (there it says little), kept within what a forearm rolls, smoothed, and closed between strokes
      tab.rl = [new Float64Array(n), new Float64Array(n)];
      var raw = [new Float64Array(n), new Float64Array(n)], rw = [new Float64Array(n), new Float64Array(n)], j0 = 0, jj; for (j = 0; j < n; j++) if (Math.abs(ts[j]) < Math.abs(ts[j0])) j0 = j;
      // (from the blow on round to it again: there the arm is well bent and only one answer fits; every other key is sought from the one before it)
      for (jj = 0; jj < n; jj++) { j = (j0 + jj) % n; pause(1); yield; pause(0);
        G = poseAt(ts[j], tab.th[2][j]);
        dir.fromArray(G.v).applyQuaternion(qO);
        for (h = 0; h < 2; h++) {
          E = h ? G.e1 : G.e0; if (!E || !Hd.has(h) || !Hd.roll) continue;
          at.fromArray(h ? G.l : G.g); O.localToWorld(at);
          poleCost(Hd, O, r.arms[h], h, at, dir, E, tab.th[h][j], h ? null : thumb, null, true, NaN); var sw = Hd.roll(h); if (sw) { raw[h][j] = sw[0]; rw[h][j] = Math.min(1, sw[1] / 0.35); }
        }
      }
      for (h = 0; h < 2; h++) {
        var u = tab.rl[h], near = function (x, ref) { return x + 2 * Math.PI * Math.round((ref - x) / (2 * Math.PI)); };
        var mr = Hd.mid ? Hd.mid(h) : 0; u[j0] = mr + Math.max(-1.7, Math.min(1.7, raw[h][j0] - mr)) * rw[h][j0];
        for (j = j0 + 1; j < n; j++) u[j] = rw[h][j] < 0.25 ? u[j - 1] : u[j - 1] + (near(raw[h][j], u[j - 1]) - u[j - 1]) * rw[h][j];
        for (j = j0 - 1; j >= 0; j--) u[j] = rw[h][j] < 0.25 ? u[j + 1] : u[j + 1] + (near(raw[h][j], u[j + 1]) - u[j + 1]) * rw[h][j];
        for (j = 0; j < n; j++) u[j] = mr + Math.max(-1.7, Math.min(1.7, u[j] - mr));
        var gp = u[n - 1] - u[0], t9 = ts[n - 1]; for (j = 0; j < n; j++) if (ts[j] > t9 - 0.3) u[j] -= gp * (ts[j] - (t9 - 0.3)) / 0.3;   /* (closed: the stroke's end eased to its beginning) */
        if (C.v === 2) { u[n - 1] = u[0]; u = tab.rl[h] = evenly(ts, u, 0.045); } else for (k = 0; k < 2; k++) { var u1 = u.slice(); for (j = 1; j < n - 1; j++) u[j] = 0.25 * u1[j - 1] + 0.5 * u1[j] + 0.25 * u1[j + 1]; }
        if (tab0) { var d0 = tab0.rl[h][0] - u[0], wb = 0.3 * (t9 - ts[0]); for (j = 0; j < n; j++) u[j] += d0 * Math.max(1 - smooth01((ts[j] - ts[0]) / wb), 1 - smooth01((t9 - ts[j]) / wb)); }
      }
      tab.sh = [new Float64Array(n).fill(1), new Float64Array(n).fill(1)]; tab.sp = new Float64Array(n); tab.q = [[], []]; var qa = [];
      for (jj = 0; jj < n; jj++) { j = (j0 + jj) % n; pause(1); yield; pause(0);
        G = poseAt(ts[j], tab.th[2][j]);
        dir.fromArray(G.v).applyQuaternion(qO);
        for (h = 0; h < 2; h++) {
          E = h ? G.e1 : G.e0; if (!E || !Hd.has(h)) continue;
          at.fromArray(h ? G.l : G.g); O.localToWorld(at);
          for (k = C.free && h ? 3 : 0; k < 6; k++) { poleCost(Hd, O, r.arms[h], h, at, dir, E, tab.th[h][j], h ? null : thumb, null, k ? 1 - k * 0.12 : true, Hd.roll ? tab.rl[h][j] : undefined); if (PE[0] <= 0.005) break; }
          // (the rod's left hand: two thirds of its turn all through. It winds the reel, round a circle no table knows, and with the wrist full round the arm came near straight, where it has two answers)
          tab.sh[h][j] = k ? 1 - Math.min(k, 5) * 0.12 : 1;
        }
        // (how fast the arms go from key to key, degrees a 1/60 s at the stroke's own pace: a hand not of this table goes about as the trunk under it does)
        var qs = [r.arms[0].sh, r.arms[0].hand, r.arms[1].sh, r.arms[1].hand, r.torso, r.hips].map(function (o9) { return o9.quaternion.clone(); });
        [0, 1].forEach(function (h9) { tab.q[h9][j] = [qs[h9 * 2], r.arms[h9].el.quaternion.clone()]; }); qs.two = !!G.e1; qa[j] = qs;
      }
      for (j = 1; j < n; j++) { var an = qa[j].map(function (q9, i9) { return q9.angleTo(qa[j - 1][i9]); }); tab.sp[j - 1] = Math.max(an[0], an[1], qa[j].two ? Math.max(an[2], an[3]) : 1.5 * (an[4] + an[5])) * 180 / Math.PI / Math.max(1e-3, ts[j] - ts[j - 1]) / 60; }
      for (h = 0; h < 2; h++) { var s1 = tab.sh[h].slice(); for (j = 1; j < n - 1; j++) tab.sh[h][j] = Math.min(s1[j], 0.25 * s1[j - 1] + 0.5 * s1[j] + 0.25 * s1[j + 1]); if (tab0) tab.sh[h][0] = tab.sh[h][n - 1] = tab0.sh[h][0]; else if (C.v === 2) tab.sh[h][0] = tab.sh[h][n - 1] = Math.min(tab.sh[h][0], tab.sh[h][n - 1]); }
      return tab;
    }
    function clipHand(Hd, O, A, i, at, dir, E, thumb, tab, t) {
      var k, th = tabAt(tab, i, t), j = tab.i, sh = tab.sh[i][j] + (tab.sh[i][j + 1] - tab.sh[i][j]) * Math.max(0, Math.min(1, (t - tab.t[j]) / (tab.t[j + 1] - tab.t[j])));
      var fr = Math.max(0, Math.min(1, (t - tab.t[j]) / (tab.t[j + 1] - tab.t[j])));
      // (sought from where the table has this arm: hand and forearm hang on each other and now and then another answer is found, the arm straight - for one frame it flew there)
      var Q0 = tab.q && tab.q[i][j], Q1 = tab.q && tab.q[i][j + 1]; if (Q0 && Q1) { A.sh.quaternion.slerpQuaternions(Q0[0], Q1[0], fr); A.el.quaternion.slerpQuaternions(Q0[1], Q1[1], fr); }
      poleCost(Hd, O, A, i, at, dir, E, th, thumb, null, sh > 0.995 ? true : sh, Hd.roll ? tab.rl[i][j] + (tab.rl[i][j + 1] - tab.rl[i][j]) * fr : undefined);
      // (still wrung, in the quick of the stroke: the hand turns to the haft only as far as a forearm rolls; the haft lies a little aslant in the fist)
      if (Math.abs(PE[1]) > ROLL) { var f0 = 0, f1 = 1, fm; for (k = 0; k < 4; k++) { fm = (f0 + f1) / 2; poleCost(Hd, O, A, i, at, dir, E, th, thumb, null, fm); if (Math.abs(PE[1]) > ROLL) f1 = fm; else f0 = fm; } poleCost(Hd, O, A, i, at, dir, E, th, thumb, null, f0 < 0.3 ? true : f0); }
      return PE[0];
    }
    function clipPose(K2, C, kt, O, P) {
      var AM = window.AFKMotion, r = K2.r, M = K2.mo || (K2.mo = { imp: null, tab: null });
      M.leg = K2.legLen; M.arm = limbLen(K2.arm[0]) * 0.97;
      if (C.v === 2) {
        M.hipY = K2.hipY0 * K2.hipS; M.ankY = Math.max(0.006, r.afkAnkleY || 0); takeKit(K2, kt.S, C, O, P, M);
        if (C.kind === 'loop' ? kt.t < K2.vt - C.last * 0.3 : K2.vt >= 0 && kt.t < 0) { K2.vn = (K2.vn || 0) + 1; M.ti = takeNext(M, C, r.afkHands && r.afkHands.has(0)); if (M.tabs[M.ti] && M.tabs[M.ti].fine) { M.tabs[M.ti] = M.tabs[M.ti].fine; M.tabs[M.ti].k = M.imp.k; } }
        K2.vt = kt.t; M.kt = kt; M.C = C; M.tab = M.tabs[M.ti] || null;
        var G2 = takePose(K2, C.takes[M.ti], kt.t, O, P, M, Tm, M.tab ? tabAt(M.tab, 2, kt.t) : 0); clipFeet(K2, O, MO);
        var e2 = Math.max(K2.legs[0].ch.err, K2.legs[1].ch.err);
        if (e2 > 0.004) { MO.hip[1] -= Math.min(0.08, e2); clipBody(K2, O, MO); clipFeet(K2, O, MO); }
        K2.moOn = true; lastKit = K2; return G2;
      } M.hipY = K2.hipY0 * K2.hipS; M.ankY = Math.max(0.006, r.afkAnkleY || 0);
      var ik = P ? C.name + ':' + P.name + ':' + P.c[1].toFixed(4) + ':' + (K2.bodyN || 0) : '';   /* (this clip, tool and body: a hero in another shape is another body) */
      // this body's own impact: where its tool's working end is as the stroke lands (place() stands the hero by it)
      if (!P && M.imp) { M.imp = null; M.tab = null; M.job = null; }   // (the axe's art still on its way: nothing of the trade before)
      if (P && (!M.imp || M.imp.k !== ik)) { M.job = null; M.kept = tabsOf(K2, C, P, ik); M.tab = M.kept[0] || null; if (M.tab) K2.tk = 0; clipBody(K2, O, AM.body(C, 0, M, null, 0, MO)); M.imp = clipGrip(K2, O, MO, P, null); M.imp.k = ik; }
      M.kt = kt; M.C = C;
      if (K2.vt >= 0 && kt.t < 0) K2.vn = (K2.vn || 0) + 1; K2.vt = kt.t;   /* (a stroke's small differences run from rest to rest, counted here: the action's own stroke number changes at the blow, and the hand leapt there) */
      var B = AM.body(C, kt.t, M, AM.vary(C, K2.vn || 0), Tm, MO);
      clipBody(K2, O, B); clipFeet(K2, O, B);
      var e = Math.max(K2.legs[0].ch.err, K2.legs[1].ch.err);
      if (e > 0.004) { r.hips.position.y -= e / K2.hipS; O.updateMatrixWorld(true); clipFeet(K2, O, B); }   // (a stride too long for these legs: the hips come down to it)
      K2.moOn = true; lastKit = K2;
      var G = clipGrip(K2, O, B, P, M.imp, M.tab ? tabAt(M.tab, 2, kt.t) : 0); G.rest = B.rest;
      if (P && !P.hold) P.g.position.y = -G.sl / K2.handS;   // (the tool hung below the sliding hand)
      return G;
    }
    // (the joints DC3D never writes, back as they were made)
    function clipClear(K2) { K2.moOn = false; if (K2.tool && !K2.tool.hold) K2.tool.g.position.y = 0;  K2.legs.forEach(function (Lg) { if (Lg.Lg.ankle) Lg.Lg.ankle.rotation.y = Lg.Lg.ankle.rotation.z = 0; Lg.Lg.hip.rotation.y = Lg.Lg.hip.rotation.z = 0; }); }

    function update(fig, dt, on, ctx, spec, hooks) {
      Tm += dt;
      var trade = ctx && ctx.trade, S = motion(trade);
      var want = on && S && fig && fig.ready ? 1 : 0;
      if (trade !== lastTrade) { lastTrade = trade; cyc.hitOnce = false; }
      blend += (want - blend) * Math.min(1, dt / 0.12);
      if (want && blend > 0.995) blend = 1;
      if (!want && blend < 0.01) blend = 0;
      // (the task left work while the pose fades: it fades out on the trade it was)
      if (S) poseTrade = trade;
      else if (blend > 0 && motion(poseTrade)) { trade = poseTrade; S = motion(trade); }
      else blend = 0;
      if (!fig || !fig.ready || !fig.h.e) { stat.pose = null; return; }
      var K2 = kitOf(fig); if (!K2) { stat.pose = null; return; }
      var r = K2.r, O = fig.h.object3D;
      if (lastKit && lastKit !== K2) lastKit = null;   // (another figure: its own impact point is worked out when it is first posed)
      if (!(fig.fight && fig.fight.w > 0)) r.hips.position.z = K2.hz0;   // (DC3D never sets it: the last frame's step in to the work goes; fight3d.js puts back its own)
      // the pieces this trade wants on this figure
      var C = (S && CLOTHES[trade]) || {}, tt = toolTier(trade, spec, ctx && ctx.tier), live = S && blend > 0 && fig.work === trade;   // (only on the work look: a fight figure keeps its weapon)
      var tKey = live && S.tool ? S.tool + ':' + tt.tier + ':' + tt.temper + ':' + (artData(S.tool) ? 'a' : 'f') : '';
      if (tKey !== K2.toolKey) { dropPiece(K2.tool); K2.tool = tKey ? mount(K2, K2.gR, S.tool, tt, fig) : null; K2.toolKey = tKey; }
      var oKey = live && S.off && artData(S.off) ? S.off + ':' + tt.tier : '';
      if (oKey !== K2.offKey) { dropPiece(K2.off); K2.off = oKey ? mount(K2, K2.gL, S.off, tt, fig) : null; K2.offKey = oKey; }
      // (at the trade's own bench only: scene3d gives a place - the house - no splash, and its bench stands otherwise)
      var sKey = live && S.stock && hooks && hooks.splash ? S.tool + ':' + (K2.sz || 1) : ''; if (sKey !== (K2.stockKey || '')) { dropPiece(K2.stock); K2.stock = sKey ? stockPiece(S, K2.sz) : null; if (K2.stock) fig.h.object3D.add(K2.stock.g); K2.stockKey = sKey; }
      if (K2.stock) K2.stock.g.visible = blend > 0.3;
      var hKey = live && C.hat && artData(C.hat) ? C.hat : '';
      // (seated again when a realistic body comes on or goes: its own head box)
      if (hKey !== K2.hatKey || (K2.hat && K2.hat.bodyBox !== (K2.r.afkHeadBox || null))) { dropPiece(K2.hat); K2.hat = hKey ? wearArt(K2, fig, C.hat, 'head') : null; K2.hatKey = hKey;
        if (r.afkTuck) r.afkTuck(K2.hat ? K2.hat.g : null); }   // (a realistic body's crest, topknot or high hair drawn in under the hat)
      var aKey = live && C.apron && artData(C.apron) ? C.apron : '';
      if (aKey !== K2.apronKey || (K2.apron && (K2.apron.on || null) !== (r.afkApron || null))) { dropPiece(K2.apron); K2.apron = aKey ? wearArt(K2, fig, C.apron, 'hips') : null; K2.apronKey = aKey; }
      // the fight look's own weapon, shield and cape (while the work look is on its way): put away
      var away = blend > 0.02, fb = fig.afkFbWeapon;
      if (r.weapon && r.weapon !== fb) r.weapon.visible = !away;
      ['shield', 'offWpn', 'tome', 'cape'].forEach(function (k) { var x = r[k]; if (x && x.isObject3D) x.visible = !away; });
      // the fishing line and float: out while the rod is
      var fishOn = !!(live && S.fish && K2.tool && blend > 0.3);
      if (fishOn) lineKit(K2, O);
      lineShow(K2, O, fishOn);
      if (blend <= 0) { stat.pose = null; K2.pt = K2.lq = null; if (K2.moOn) clipClear(K2); if (K2.held && r.afkHands) { r.afkHands.free(0); r.afkHands.free(1); K2.held = null; } return; }
      var Hd = takeHold(K2, S); if (Hd === false) { K2.tool.g.visible = false; K2.tk = 0; K2.pt = null; stat.pose = null; return; }
      if (K2.tool) K2.tool.g.visible = blend > 0.3;
      if (K2.off) K2.off.g.visible = blend > 0.3;

      // ---- the key of this moment
      var MC = clipOf(S);
      var kt = keyAt(MC && MC.v === 2 && MC.kind !== S.kind ? { kind: MC.kind, n: S.n } : S, Tm, MC ? clipTrack(MC, S) : null, MC && MC.v === 2 ? Math.max(1, Math.round(cyc.dur / MC.beat)) : 0), V2C = MC && MC.v === 2;
      if (V2C) { kt.S = S; if (MC.kind === 'loop') kt.t = kt.lp * MC.last; trackAt(S, MC, kt.t, kt); if (S.stir) { kt.a = kt.b = S.stir.key; kt.w = 0; } }
      var At = V2C ? S.clipAt : null, A = fullKey(S, kt.a, K2.sz, At), B = fullKey(S, kt.b, K2.sz, At), w = kt.w, key = {};
      NUMS.forEach(function (n) { key[n] = A[n] + (B[n] - A[n]) * w; });
      key.f = lerpA(A.f, B.f, w);
      // fishing: small twitches of the rod while the float waits, quick ones as the fish bites
      var Xf = V2C && MC.fish || S.fish, tk = kt.t, twv = 0;
      if (Xf && tk != null && tk > Xf.land && tk < -0.04) {
        var tq = Math.max(0, Math.sin(Tm * 1.3) * Math.sin(Tm * 3.7) - 0.3) * 0.12 + (tk > -0.5 ? 0.035 * Math.sin(tk * 46) : 0);
        A = Object.assign({}, A, { v: [A.v[0], A.v[1] + tq, A.v[2]] }); B = Object.assign({}, B, { v: [B.v[0], B.v[1] + tq, B.v[2]] });
        twv = tq; key.bd += tk > -0.5 ? 0.05 * (0.5 + 0.5 * Math.sin(tk * 46)) : 0;
      }
      if (K2.tool && K2.tool.bend) bendRod(K2.tool, key.bd);
      var P = K2.tool, G = mixGrip(gripOf(A, P), gripOf(B, P), w);
      var eye = A.l === 'eye' || B.l === 'eye';
      var Lt = eye ? null : (A.l && B.l ? lerpA(A.l, B.l, w) : A.l || B.l);
      if (Lt && S.hide && lastHide && lastHide.k) Lt = [Lt[0], Lt[1] + lastHide.l[1] * lastHide.k, Lt[2] + lastHide.l[2] * lastHide.k];   // (on the hide as it lies)
      if (G && S.hide && lastHide && lastHide.r) { G.g[1] += lastHide.r; key.ln += -lastHide.r * 3; key.hx -= -lastHide.r * 1.5; }
      var GL = (A.lp || B.lp) && K2.off ? mixGrip(gripOf(A, K2.off, 'l'), gripOf(B, K2.off, 'l'), w) : null;
      key.ln += Math.sin(Tm * 2.1) * 0.012;   // (a breath while holding)

      // ---- save DC3D's pose; the limbs start from the last solution
      var J = K2.J, i, AR = [r.arms[0].sh, r.arms[0].el, r.arms[0].hand, r.arms[1].sh, r.arms[1].el, r.arms[1].hand];
      if (Hd) [0, 3].forEach(function (q) { AR[q].rotation.y = 0; AR[q + 1].rotation.y = AR[q + 1].rotation.z = 0; AR[q + 2].rotation.y = AR[q + 2].rotation.z = 0; });   // (what the last frame's turned hand left where DC3D writes nothing)
      var dcQ = Hd && (blend < 1 || (MC && !(K2.mo && K2.mo.tab && K2.tk >= 1))) ? AR.map(function (o) { return o.quaternion.clone(); }) : null;
      for (i = 0; i < J.length; i++) K2.dc[i] = J[i].o[J[i].k][J[i].ax];
      if (K2.last) for (i = 0; i < J.length; i++) if (K2.limb[i]) J[i].o[J[i].k][J[i].ax] = K2.last[i];

      // ---- the body
      // (a realistic body (body3d.js) stands higher at the hips, its ankle joint above the sole; kneeling and crouching go down
      // to DC3D's hip height, so the low stations are reached as with DC3D's figure)
      var qO = O.getWorldQuaternion(new T.Quaternion()), qOi = qO.clone().invert();
      if (MC && kt.t != null && dt > 0) {   // (the figure keeps its own time, K2.pt: where the game's clock leaps it follows as fast as an arm goes, see follow())
        var tp = K2.ptC === MC ? K2.pt : null, tg = kt.t; K2.ptC = MC;
        if (MC.kind !== 'loop' && tp != null && K2.mo && K2.mo.tab) follow(K2.mo.tab, MC, kt, tp, dt, S.back);
        if (V2C && MC.kind === 'loop') {   // (an action begun in the middle of a stroke: the loop goes on from where the arm is and falls back into step over the next stroke)
          var LL9 = MC.last, w9 = function (x) { return x - LL9 * Math.round(x / LL9); };
          if (K2.lt != null && Math.abs(w9(tg - K2.lt)) > 0.05 + 2 * dt) K2.lag = w9((K2.lag || 0) - w9(tg - K2.lt - dt));
          K2.lt = tg; if (K2.lag) { K2.lag = Math.sign(K2.lag) * Math.max(0, Math.abs(K2.lag) - 0.5 * dt); kt.t = ((tg + K2.lag) % LL9 + LL9) % LL9; kt.hit = tp != null && kt.t < tp - LL9 * 0.5; }   /* (the dust and the sound when the arm is there, not when the clock says) */
        }
        // (the frame that would pass the blow shows the blow, however long it took)
        if (tp != null && MC.kind !== 'loop' && tp < 0 && kt.t > 0.003) kt.t = 0;
        else if (tp != null && V2C && MC.kind === 'loop' && kt.t < tp - LL9 * 0.5 && kt.t > 0.003) { kt.t = 0; K2.lag = w9(-tg); kt.hit = true; }
        K2.pt = kt.t;
        if (MC.kind !== 'loop') kt.hit = kt.t >= 0 && (kt.hit || (tp != null && tp < 0));   /* (the chips fly when the bit is there) */
      }
      if (MC) {
        K2.bodyN = fig.afkBody ? fig.afkBody.n : 0; K2.bodyKey = fig.afkBody ? fig.bodyKey : null; if (V2C) { K2.mo = K2.mo || { imp: null, tab: null }; K2.mo.twitch = twv; K2.mo.left = GL ? GL.g : P && P.two ? null : Lt;
          // (the left hand's place at any moment of the stroke: a table is made for all of them, whatever the moment it is made at)
          K2.mo.leftAt = GL || P && P.two || S.stir || eye || !Lt ? null : function (t9) { var q = trackAt(S, MC, t9, {}), a9 = fullKey(S, q.a, K2.sz, At).l, b9 = fullKey(S, q.b, K2.sz, At).l; return Array.isArray(a9) && Array.isArray(b9) ? lerpA(a9, b9, q.w) : K2.mo.left; }; }
        G = clipPose(K2, MC, kt, O, P); stat.clip = MC.name; if (P && P.bend && V2C) bendRod(P, MO.bd + (key.bd - (A.bd + (B.bd - A.bd) * w)));
      }
      else {
      stat.clip = null; if (K2.moOn) clipClear(K2);
      var hx = r.afkHipDC !== undefined && r.afkHipDC < K2.hipY0 ? (K2.hipY0 - r.afkHipDC) * Math.min(1, Math.max(0, (key.d - 0.03) / 0.12)) : 0;
      r.hips.position.y = K2.hipY0 - key.d / K2.hipS - hx; r.hips.position.x = 0;
      r.hips.rotation.y = key.hy; r.hips.rotation.z = 0;
      r.torso.rotation.x = key.ln; r.torso.rotation.y = key.tw - key.hy * 0.5; r.torso.rotation.z = key.tz;
      if (r.head) { r.head.rotation.x = key.hx; r.head.rotation.y = 0; }
      O.updateMatrixWorld(true);
      // the legs: the feet planted where the key puts them, flat on the ground
      // (a realistic body's ankle joint stands above its sole: the joint is put that much over the ground, or the boots sank into it)
      var ankY = Math.max(0.006, r.afkAnkleY || 0), plant = function (its) {
        for (var i = 0; i < 2; i++) {
          var Lg = K2.legs[i], left = Lg.Lg.s > 0;
          var fx = left ? key.f[0] : key.f[2], fz = left ? key.f[1] : key.f[3];
          Lg.Lg.hip.rotation.y = -key.hy * 0.7;
          V3.set(fx, ankY, fz); O.localToWorld(V3);
          solve(Lg.ch, V3.clone(), its);
          if (Lg.Lg.ankle) Lg.Lg.ankle.rotation.x = -(Lg.Lg.hip.rotation.x + Lg.Lg.knee.rotation.x);
        }
        O.updateMatrixWorld(true);
      };
      // where an arm is too short for its work (a short hero's, or a big chest's between them) the body goes to it: the hips are carried
      // over the planted feet by what either hand lacks (each shoulder drawn to within an arm's length of its hand's place in turn), and
      // the hips lowered where a stride is too long for the legs
      var hip0 = r.hips.position.clone(), Lz = K2.lean.set(0, 0, 0), carry = function () {
        var m = 0.17; Lz.x = Math.max(-m, Math.min(m, Lz.x)); Lz.z = Math.max(-m, Math.min(m, Lz.z)); Lz.y = Math.max(-0.12, Math.min(0.02, Lz.y));
        r.hips.position.set(hip0.x + Lz.x / K2.hipS, hip0.y + Lz.y / K2.hipS, hip0.z + Lz.z / K2.hipS); O.updateMatrixWorld(true);
      };
      var need = [G ? [K2.arm[0], new T.Vector3().fromArray(G.g)] : null, null];
      if (GL) need[1] = [K2.arm[1], new T.Vector3().fromArray(GL.g)];
      else if (P && P.two && G) need[1] = [K2.arm[1], new T.Vector3().fromArray(G.g).addScaledVector(V1.fromArray(G.v), P.s2 * 0.6 * WPM * (P.ts || 1))];
      else if (Lt) need[1] = [K2.arm[1], new T.Vector3().fromArray(Lt)];
      need.forEach(function (q) { if (q) { q[2] = O.worldToLocal(q[0].root.getWorldPosition(new T.Vector3())); q[3] = limbLen(q[0]) * (Hd ? 0.94 : 0.97); } });   // (a hand turned to a handle reaches less far than one held straight on)
      for (var it0 = 0; it0 < 12; it0++) need.forEach(function (q) {
        if (!q) return; V1.subVectors(q[1], q[2]).sub(Lz); var ex = V1.length() - q[3], nr = Hd ? V1.length() - q[3] * 0.45 : 0; if (ex <= 0 && nr >= 0) return;
        if (ex <= 0) ex = nr;   // (or too near: an arm folds only so far, the body draws back)
        Lz.addScaledVector(V1.normalize(), ex); Lz.y = Math.max(-0.12, Math.min(0.02, Lz.y));
      });
      carry(); plant(4);
      var legErr = function () { return Math.max(K2.legs[0].ch.err, K2.legs[1].ch.err); }, sunk = legErr(), ly0 = Lz.y;
      if (sunk > 0.005) { Lz.y -= sunk; carry(); plant(4); if (legErr() > sunk * 0.8) { Lz.y = ly0; carry(); plant(4); } }
      }
      // (a point still past the arm: as far toward it as the arm goes, so the arm does not hunt about for it)
      var within = function (ch, tgt) { ch.root.getWorldPosition(V1); V2.subVectors(tgt, V1); var d = V2.length(), m = limbLen(ch) * 0.99; ch.over = Math.max(0, d - m); return d > m ? V2.multiplyScalar(m / d).add(V1).clone() : tgt; };
      // the right arm: the grip where the key puts the tool
      var wq = new T.Quaternion();
      if (G) {
        V3.fromArray(G.g); O.localToWorld(V3);
        var rt = V3.clone(); solveBest(K2.arm[0], within(K2.arm[0], V3.clone()), 6); K2.arm[0].err += K2.arm[0].over;
        toolQuat(O, G, wq);
        setGripQuat(K2.gR, wq); K2.gR.updateMatrixWorld(true);
      }
      // the left: its own tool, the handle, a point, or the eye
      var lt = null;
      if (GL) { lt = new T.Vector3().fromArray(GL.g); O.localToWorld(lt); }
      else if (P && P.two && G) {
        // (on a rod's reel: winding the line in, the hand turning the crank)
        var cr = Xf && tk != null && tk > Xf.reel && tk < Xf.home ? Math.sin(Math.PI * (tk - Xf.reel) / (Xf.home - Xf.reel)) : 0, th = Tm * 13;
        lt = new T.Vector3(0.035 * cr * Math.cos(th), P.s2, 0.035 * cr * (1 + Math.sin(th))); P.g.localToWorld(lt);
      }
      else if (eye && r.head) { var hp = new T.Vector3(); r.head.getWorldPosition(hp); O.worldToLocal(hp); hp.x += 0.03; hp.y -= 0.0; hp.z += 0.1; lt = O.localToWorld(hp); }
      else if (Lt) { lt = new T.Vector3().fromArray(Lt); O.localToWorld(lt); if (At && K2.lay) lt.y += K2.lay; if (At && At.lh === 'hold' && K2.layAt) lt.fromArray(K2.layAt); }   // (lay: on the piece that lies on the bench, benchwork3d.js)
      else if (A.lp || B.lp) {
        // (the off-hand tool's art not here: the hand where it would hold it)
        var Tn = TOOLS[S.off] || { m: 0.2 }, nom = { c: [0, Tn.m * (Tn.c === 'pan' ? 0.6 : 1), 0] };
        var GN = mixGrip(gripOf(A, nom, 'l'), gripOf(B, nom, 'l'), w);
        if (GN) { lt = new T.Vector3().fromArray(GN.g); O.localToWorld(lt); }
      }
      // (a two-handed tool's off hand slides up the handle as far as it must to reach it, as a hand does through a swing)
      if (lt && !GL && P && P.two && G && !(Xf && cr > 0)) {
        K2.arm[1].root.getWorldPosition(V1); var full = limbLen(K2.arm[1]) * 0.985, up0 = P.s2 < 0 ? -0.05 : 0.07;
        for (var sl = 1; sl <= 6 && lt.distanceTo(V1) > full; sl++) { lt.set(0, P.s2 + (up0 - P.s2) * sl / 6, 0); P.g.localToWorld(lt); }
      }
      if (lt) { solveBest(K2.arm[1], within(K2.arm[1], lt), 8); K2.arm[1].err += K2.arm[1].over; }
      var wq2 = null;
      if (K2.off) {
        var GLq = GL || mixGrip(gripOf({ g: [0, 0, 0], v: A.lv, a: A.la }, null), gripOf({ g: [0, 0, 0], v: B.lv, a: B.la }, null), w);
        wq2 = new T.Quaternion(); toolQuat(O, GLq, wq2); setGripQuat(K2.gL, wq2);
      }
      // ---- blend with DC3D's pose
      for (i = 0; i < J.length; i++) K2.sol[i] = J[i].o[J[i].k][J[i].ax];
      K2.last = Array.prototype.slice.call(K2.sol);
      // the hands turned to what they hold (the search above only brings the fist to its place): the forearm rolled and the wrist bent until the
      // handle runs through the fist, the arm worked out again under it, the elbow where the search had it
      if (Hd) {
        var elbow = function (ch) { ch.root.getWorldPosition(V1); ch.j[3].o.getWorldPosition(V2); return O.worldToLocal(V2).sub(O.worldToLocal(V1)).toArray(); };
        if (G && Hd.has(0)) { var hd0 = P && P.hold, fr0 = P && (TOOLS[P.name] || {}).free && !V2C; if (hd0) rt.add(new T.Vector3().fromArray(hd0.at).multiplyScalar(WPM * P.ts).applyQuaternion(wq)); var dr0 = fr0 ? null : new T.Vector3().fromArray(hd0 ? norm(hd0.dir) : G.v).applyQuaternion(hd0 ? wq : qO), th0 = P && (TOOLS[P.name] || {}).thumb; var MT = G.e0 && dr0 && Hd.put.length > 7 && K2.mo && K2.mo.imp ? K2.mo : null;
          if (MT && (!MT.tab || MT.tab.k !== MT.imp.k)) {   // (once a body and tool; then the pose of this moment again)
            // (a few milliseconds of it a frame, no stall: until it is done the arms go by body3d's own search)
            var kI = MT.imp.k, tb0 = performance.now(), jr, fit9 = bodyFit(fig, r); K2.tk = 0;
            if (!MT.job || MT.job.k !== kI) { MT.tab = null; MT.job = clipTable(K2, V2C ? MC.takes[MT.ti] : MT.C, O, P, MT, Hd, qO, th0, null, fit9, null, V2C && MC.takes[MT.ti].t.length > 50); MT.job.k = kI; MT.job.ms = 0; MT.job.top = 0; }
            CLR = fit9 && !window.__afkNoClear ? fit9 : null;   /* (__afkNoClear: the table without the arms kept out of the body, to compare) */
            MT.twitch = 0; do { jr = MT.job.next(); } while (!jr.done && performance.now() - tb0 < (window.__afkTableNow ? 1e9 : 4));
            CLR = null; MT.twitch = twv; var tb1 = performance.now() - tb0; MT.job.ms += tb1; MT.job.top = Math.max(MT.job.top, tb1);
            if (jr.done) { MT.tab = jr.value; MT.tab.k = kI; MT.tab.thin = MT.tab.t.length < (V2C ? MC.takes[MT.ti] : MT.C).t.length; if (V2C) MT.tabs[MT.ti] = MT.tab; else MT.kept[0] = MT.tab; stat.tableMs = MT.job.ms; stat.tableTop = MT.job.top; MT.job = null; }
            if (V2C) takePose(K2, MC.takes[MT.ti], kt.t, O, P, MT, Tm, 0);
            else clipBody(K2, O, window.AFKMotion.body(MT.C, MT.kt.t, MT, window.AFKMotion.vary(MT.C, K2.vn || 0), Tm, MO));
            if (!MT.tab) MT = null;
          } else if (MT && V2C) {   // (the other strokes' elbows, one after the other while the first plays: they come in as they are ready)
            var tn = 0; while (MT.tabs[tn]) tn++; if (tn >= MC.takes.length) { tn = 0; while (MT.tabs[tn] && (!MT.tabs[tn].thin || MT.tabs[tn].fine)) tn++; }
            if (tn < MC.takes.length) {
              if (!MT.job) { MT.job = clipTable(K2, MC.takes[tn], O, P, MT, Hd, qO, th0, null, bodyFit(fig, r), MT.tabs[0]); MT.job.ms = 0; }
              CLR = !window.__afkNoClear ? bodyFit(fig, r) : null; var tb2 = performance.now(), jr2; MT.twitch = 0; do { jr2 = MT.job.next(); } while (!jr2.done && performance.now() - tb2 < (window.__afkTableNow ? 1e9 : 2));
              CLR = null; MT.twitch = twv; if (jr2.done) { jr2.value.k = MT.imp.k; if (MT.tabs[tn]) MT.tabs[tn].fine = jr2.value; else MT.tabs[tn] = jr2.value; MT.job = null; }
              takePose(K2, MC.takes[MT.ti], kt.t, O, P, MT, Tm, tabAt(MT.tab, 2, kt.t));
            }
          }
          K2.arm[0].err = MT ? clipHand(Hd, O, r.arms[0], 0, rt, dr0, G.e0, th0, MT.tab, MT.kt.t) : Hd.put(O, r.arms[0], 0, rt, dr0, S.elbow || elbow(K2.arm[0]), th0, S.elbow ? { swing: 0.6 } : undefined);   // (S.elbow: which way it hangs, said by the trade; the search now and then has it turned up)
          if (fr0) wq.setFromUnitVectors(V1.set(0, 1, 0), Hd.line(0, V2)); setGripQuat(K2.gR, wq); }
        if (lt && Hd.has(1)) {
          var lv = GL ? GL.v : P && P.two && G ? G.v : S.lh === 'rod' ? [0, 1, 0] : null;
          var poleS = V2C && (S.stir && S.stir.pole || S.pole);   // (the pot's hand: its elbow where the trade says, not sought from where it last was)
          var pole1 = V2C ? S.pole || [1, -0.45, -0.25] : elbow(K2.arm[1]);   // (a hand at the work beside a recorded clip: its elbow out at the side, clear of the trunk)
          // (a hand of no table, beside a recorded clip: sought from where it was the frame before - from the rough search it now and then found another answer, for one frame)
          var A1 = r.arms[1], lq = V2C && K2.lq && K2.lq.k === trade ? K2.lq : null, from = [A1.sh.quaternion.clone(), A1.el.quaternion.clone()], own1 = !poleS && !(G && G.e1 && K2.mo && K2.mo.tab); if (lq && own1) { A1.sh.quaternion.copy(lq[0]); A1.el.quaternion.copy(lq[1]); }
          var left = function () {
          if (lv) K2.arm[1].err = G && G.e1 && K2.mo && K2.mo.tab ? clipHand(Hd, O, r.arms[1], 1, lt, new T.Vector3().fromArray(lv).applyQuaternion(qO), G.e1, null, K2.mo.tab, K2.mo.kt.t) : Hd.put(O, r.arms[1], 1, lt, new T.Vector3().fromArray(lv).applyQuaternion(qO), poleS || pole1, null, poleS ? { pole: S.stir ? 1 : 0.7 } : undefined);
          if (S.hide) {   // (a low beast: the hand stays over it as far down as the arm goes, never locked straight)
            var a1 = r.arms[1], sh1 = a1.sh.getWorldPosition(new T.Vector3()), e1 = a1.el.getWorldPosition(new T.Vector3()), mx1 = (sh1.distanceTo(e1) + e1.distanceTo(a1.hand.getWorldPosition(new T.Vector3()))) * 0.95, d1 = lt.distanceTo(sh1);
            stat.over = Math.max(0, d1 - mx1); if (d1 > mx1) lt.sub(sh1).multiplyScalar(mx1 / d1).add(sh1);
          }
          if (!lv && At && At.lh === 'hold' && K2.layAt) { Hd.rod(1, K2.layAt[6], true); K2.arm[1].err = Hd.put(O, r.arms[1], 1, lt, V3.fromArray(K2.layAt, 3), pole1); }   // (the mandrel's handle, benchwork3d.js)
          else if (!lv && ((At && At.lh || S.lh) === 'flat' || At && At.lh === 'hold')) { if (K2.layKey && Hd.lay) Hd.lay(1); K2.arm[1].err = Hd.flat(O, r.arms[1], 1, lt, K2.layKey && K2.layDir ? V3.copy(K2.layDir) : V3.set(0, -1, 0), pole1); }
          }; left();
          if (V2C && own1) {
            if (lq && (A1.el.rotation.x > -0.05 || K2.arm[1].err > 0.01)) { A1.sh.quaternion.copy(from[0]); A1.el.quaternion.copy(from[1]); left(); }
            K2.lq = [A1.sh.quaternion.clone(), A1.el.quaternion.clone()]; K2.lq.k = trade;
          }
          if (wq2) setGripQuat(K2.gL, wq2);
        }
        O.updateMatrixWorld(true);
      }
      var putQ = dcQ && AR.map(function (o) { return o.quaternion.clone(); });
      // (a clip whose elbow table is still being made: the figure stays in DC3D's pose, then eases into the stroke - no jump from one search to the other)
      var bE = blend; if (MC && K2.tk != null && K2.tk < 1) { if (K2.mo && K2.mo.tab) K2.tk = Math.min(1, K2.tk + dt / 0.3); bE = blend * K2.tk * K2.tk * (3 - 2 * K2.tk); }
      if (bE < 1) {
        for (i = 0; i < J.length; i++) J[i].o[J[i].k][J[i].ax] = K2.dc[i] + (K2.sol[i] - K2.dc[i]) * bE;
        if (dcQ) AR.forEach(function (o, q) { o.quaternion.copy(dcQ[q].slerp(putQ[q], bE)); });
        O.updateMatrixWorld(true); if (G) setGripQuat(K2.gR, wq); if (wq2) setGripQuat(K2.gL, wq2);
      }
      if (Hd) Hd.done(dt);
      benchWork(K2, fig, ctx, S, spec, trade, dt, O, !!(V2C && Hd && blend >= 1 && K2.tk >= 1), P);
      if (trade === 'enchanting' && P && window.AFKSanctum) window.AFKSanctum.hold(P.g);   // (the runestone glows as the essence worked: sanctum3d.js)
      if (trade === 'herbalism' && window.AFKPlants) window.AFKPlants.hold({ fig: fig, K2: K2, ctx: ctx, t: kt.t, dt: dt, on: blend > 0.9 && !(MC && K2.tk < 0.9) });   // (the sheaf in the left fist: plants3d.js)
      // ---- the line from the rod's (bent) tip to the float
      if (fishOn && K2.fl && K2.fl.on && P && tk != null) {
        O.updateMatrixWorld(true);
        var tw = new T.Vector3().fromArray(rodTip(P)); P.g.localToWorld(tw);
        fishLine(K2, O, { fish: Xf }, kt, tw, dt, hooks);
      }
      // ---- the stroke lands: at the tool's working end
      stat.err = [+(K2.arm[0].err || 0).toFixed(3), +(lt ? K2.arm[1].err || 0 : 0).toFixed(3), +(K2.legs[0].ch.err || 0).toFixed(3), +(K2.legs[1].ch.err || 0).toFixed(3)];
      stat.pose = trade; stat.dt = dt; stat.phase = +kt.phase.toFixed(3); stat.t = kt.t != null ? +kt.t.toFixed(3) : null; stat.key = kt.a + '>' + kt.b + ':' + w.toFixed(2);
      if (MC && MC.kind !== 'loop' && kt.t < -0.02) K2.armed = true;   // (one blow, one impact: the clock's own stroke number may change under a blow shown late)
      if (kt.hit && (!MC || MC.kind === 'loop' || K2.armed) && blend > 0.8 && !(MC && K2.tk < 0.6) && kt.stroke !== fired && hooks && hooks.impact) {   // (no chips while the figure still waits for its table)
        fired = kt.stroke; stat.impacts++;
        var tip = null;
        O.updateMatrixWorld(true);
        if (fishOn && K2.fl && K2.fl.on) tip = K2.fl.pos.clone();   // (fishing: the strike, at the float)
        else if (P) { tip = new T.Vector3().fromArray(P.tip); P.g.localToWorld(tip); }
        else if (G) { tip = new T.Vector3().fromArray(G.g); O.localToWorld(tip); }
        stat.tip = tip ? [+tip.x.toFixed(3), +tip.y.toFixed(3), +tip.z.toFixed(3)] : null;
        K2.armed = false; hooks.impact(trade, tip, !!kt.last);
      }
    }
    // what lies on the bench (benchwork3d.js): the thread, the tier's colour, the left hand's lift
    function benchWork(K2, fig, ctx, S, spec, trade, dt, O, on, P) {
      if (window.AFKWorkshops) window.AFKWorkshops.tick(trade, ctx && ctx.tier, K2.stock && K2.stock.g, !!(ctx && ctx.house));   // (workshops3d.js: the colour of the wood or leather worked)
      if (window.AFKCookery) window.AFKCookery.hold(trade, K2.off, !!(ctx && ctx.house));   // (cookery3d.js: what is in the pan or the mortar)
      var BW = window.AFKBenchWork; if (!BW || !(trade === 'tailoring' || trade === 'jewelcrafting' || trade === 'leatherworking')) { if (BW && K2.layKey) BW.live(); K2.lay = 0; K2.layKey = ''; return; }
      var p = fullKey(S, S.at === 'H' ? 'H' : S.track[0][1], K2.sz).p, eye = null;
      if (trade === 'tailoring' && P && P.g.visible) { eye = new T.Vector3(P.tip[0], P.box[1], P.tip[2]); P.g.localToWorld(eye); eye = eye.toArray(); }
      BW.tick({ T: T, O: O, K2: K2, trade: trade, tier: ctx && ctx.tier, on: on, skin: fig.afkBody && fig.afkBody.mesh, body: fig.afkBody ? fig.afkBody.n : 0, c: [p[0], p[1], p[2], O.position.y], house: !!(ctx && ctx.house), dt: dt, needle: eye });
    }
    // where the hero stands for a trade: the key's working end on the station, turned as the trade wants
    // (at {x, z}: a station of its own - the house's bench, its anvil - in place of the trade's place)
    // the carcass as it came to lie (it falls another way each time): its skin is read once, before it is seen, and it is turned and moved so that its flank
    // is where the knife works, the left hand on what lies under it (the hero stands at the usual spot from the start)
    var lastHide = null;
    function hidePts(o, most) {
      var P = [], v = new T.Vector3(), l = [], n = 0; o.updateMatrixWorld(true);
      o.traverse(function (m) { var a = m.isMesh && m.visible && (m.layers.mask & 1) && m.geometry && m.geometry.attributes.position; if (a) { l.push(m); n += a.count; } });
      var st = Math.max(1, Math.floor(n / most));
      l.forEach(function (m) { for (var a = m.geometry.attributes.position, i = 0; i < a.count; i += st) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); if (isFinite(v.x)) P.push([v.x, v.y, v.z]); } });
      return P;
    }
    function hideAt(station, st, rot, S, pc, sz) {
      var H = station.hide || (station.hide = { }), i, k; lastHide = H;
      var lie = station.lie && station.lie(); if (!lie && (!station.fig || !station.fig.ready)) return;   // (lie: quarry3d.js's animal, laid where the knife goes in: it is not turned or moved)
      if (H.lie !== lie) { H.lie = lie; H.set = false; }
      if (!H.set || H.sz !== sz) {
        // (u across, w ahead of the usual contact, in the hero's own directions; cells of 4 cm: the highest and the nearest skin of each)
        var c = Math.cos(rot), s = Math.sin(rot), C = 0.04, ls = fullKey(S, 'R', sz).l, key = function (u, w) { return Math.round(u / C) + ',' + Math.round(w / C); };
        var top, best = null, topAt = function (u, w) { var a = 0, x, z; for (x = -1; x < 2; x++) for (z = -1; z < 2; z++) a = Math.max(a, top[key(u + x * C, w + z * C)] || 0); return a; };
        var turned = function (P, y) { var a = Math.cos(y), b = Math.sin(y); return P.map(function (p) { var dx = p[0] - station.x, dz = p[2] - station.z; return [station.x + dx * a + dz * b, p[1], station.z - dx * b + dz * a]; }); };
        var read = function (P) {
          var near = {}, b0 = null, k, i, j, mid = [0, 2].map(function (x) { return P.map(function (p) { return p[x]; }).sort(function (a, b) { return a - b; })[P.length >> 1]; }), mu = (mid[0] - st.x) * c - (mid[1] - st.z) * s, mw = (mid[0] - st.x) * s + (mid[1] - st.z) * c; top = {};
          P.forEach(function (p) {
            var dx = p[0] - st.x, dz = p[2] - st.z, u = dx * c - dz * s, w = dx * s + dz * c, a = key(u, w); if (!(top[a] >= p[1])) top[a] = p[1];
            if (p[1] > 0.05 && p[1] < 0.26) { a = Math.round(u / C); if (!(near[a] <= w)) near[a] = w; }
          });
          for (k = -20; k <= 20; k++) {
            var w0 = near[k]; if (w0 == null || Math.abs(w0) > 0.8) continue;
            var u0 = k * C, cost = Math.hypot(u0, w0) * 0.08 + Math.min(0.45, Math.max(0, Math.hypot(u0 - mu, w0 - mw) - 0.12)) * 0.8, y = 0; for (i = -2; i <= 4; i++) for (j = 1; j <= 6; j++) y += Math.min(0.24, top[key(u0 + i * C, w0 + j * C)] || 0); cost += (0.24 - y / 42) * 4;   // (the trunk, not a paw or an antler)
            for (i = -5; i <= 5; i++) if (near[k + i] != null) cost += Math.max(0, w0 - 0.02 - near[k + i]) * 0.6;   // (legs and head that would lie in the hero)
            var hu = u0 - pc[0], hw = w0 - pc[2], over = 0, x, z;   // (the camera looks from +z: no high back between it and the hero)
            for (x = -3; x <= 3; x++) for (z = 2; z <= 24; z++) { var ax = x * C, az = z * C; over = Math.max(over, topAt(hu + ax * c - az * s, hw + ax * s + az * c) - 0.45 * (sz || 1)); }
            cost += over * 14;
            if (!b0 || cost < b0.cost) b0 = { cost: cost, u: u0, w: w0 + (topAt(u0, w0 + 0.06) < 0.16 ? 0.07 : 0.035) };
          }
          return b0;
        };
        if (lie) H.pts = lie;
        else if (!H.set) {
          if (!(station.calm >= 40)) return;
          H.pts = hidePts(station.fig.h.object3D, 3000);
          // (nobody has seen it yet: it is turned to lie with its flank to the hero)
          var yaw = 0; for (k = 0; k < 16; k++) { var b1 = read(turned(H.pts, k * Math.PI / 8)); if (b1 && (!best || b1.cost < best.cost - 1e-6)) { best = b1; yaw = k * Math.PI / 8; } }
          station.fig.h.object3D.rotation.y += yaw; H.pts = turned(H.pts, yaw);
        }
        H.set = true; H.sz = sz; best = read(H.pts); if (lie) best = { u: 0, w: 0 };
        H.u = best ? best.u : 0; H.w = best ? best.w : 0; H.l = [0, 0, 0];
        // (a low beast: knife and chest go down to it)
        H.r = best ? Math.max(-0.11, Math.min(0, topAt(H.u, H.w + 0.04) - 0.15)) : 0;
        // the left hand: straight down on the skin, a little further in where there is none under it yet
        if (best) for (k = 0; k <= 6; k++) { var lw = ls[2] - pc[2] + k * 0.025, ty = topAt(H.u + ls[0] - pc[0], H.w + lw); if (ty > 0.09) { H.l = [0, Math.max(-0.09, Math.min(0.06, ty + 0.008 - ls[1])), k * 0.025]; break; } }
        if (lie) { H.y = topAt(0, 0.04); H.k = 1; return; }
        var mx = -(H.u * c + H.w * s), mz = H.u * s - H.w * c, o = station.fig.h.object3D.position; o.x += mx; o.z += mz; H.pts.forEach(function (p) { p[0] += mx; p[2] += mz; }); H.k = 1;
      }
    }
    function place(trade, station, rot0, sz, at) {
      var S = motion(trade); if (!S || S.at == null) return null;
      // (fishing: on the bank, facing where the float lands)
      if (S.fish) return { x: FISH_STAND.x, z: FISH_STAND.z, rot: Math.atan2(STATION.fishing.x - FISH_STAND.x, STATION.fishing.z - FISH_STAND.z) };
      var rot = S.rot != null && !at ? S.rot : rot0;
      var key = fullKey(S, S.at === 'H' ? 'H' : S.track[0][1], sz);
      var pc = key.p || key.g; if (!pc) return null;
      // (a recorded motion: the figure's own impact point and the way its bit comes in, once the figure has been posed)
      var mi = !at && S.tree && clipOf(S) && lastKit && lastKit.moOn && lastKit.mo && lastKit.mo.imp;
      if (mi) { var hl = Math.hypot(mi.f[0], mi.f[2]) || 1; pc = mi.p; key = { v: mi.v, a: cross(mi.f, mi.v), f: [mi.f[0] / hl, 0, mi.f[2] / hl] }; }
      var st = at || STATION[trade];
      if (at) trade = '';
      if (trade === 'mining' && station) st = { x: station.x - 0.22, z: station.z + 0.04 };
      if (trade === 'skinning' && station) { st = { x: station.x - 0.13, z: station.z }; hideAt(station, st, rot, S, pc, sz); }
      if (S.bite) { biteRot = rot; if (window.AFKMine && trade === 'mining') st.x = window.AFKMine.skin(pc[1], st.z); }   // (the face leans: how far in it is at the height of this body's blow)
      var cs = Math.cos(rot), sn = Math.sin(rot);
      if (S.tree) {
        // the edge bites the trunk: the trunk's middle lies past the edge, along its face
        var v = norm(key.v), f = key.f || norm(cross(v, key.a)), fx = f[0] * cs + f[2] * sn, fz = -f[0] * sn + f[2] * cs;
        st = { x: S.tree.x - fx * S.tree.r, z: S.tree.z - fz * S.tree.r };
      }
      if (!st) return null;
      cs = Math.cos(rot); sn = Math.sin(rot);
      return { x: st.x - (pc[0] * cs + pc[2] * sn), z: st.z - (-pc[0] * sn + pc[2] * cs), rot: rot, lift: liftOf(S, sz) };
    }
    function info(fig, ctx, spec) {
      var trade = ctx && ctx.trade, S = motion(trade), K2 = fig && fig.afkWork, tt = toolTier(trade, spec, ctx && ctx.tier);
      return {
        pose: stat.pose, dt: stat.dt || 0, clip: stat.clip || null, take: K2 && K2.mo && K2.mo.tabs ? [K2.mo.ti, K2.mo.tabs.filter(Boolean).length] : null, tableMs: stat.tableMs || 0, tableTop: stat.tableTop || 0, table: !!(fig && fig.afkWork && fig.afkWork.mo && fig.afkWork.mo.tab && fig.afkWork.tk >= 1), deep: (function () { var K9 = fig && fig.afkWork, F9 = K9 ? bodyFit(fig, K9.r) : null; return F9 ? [armIn(F9, K9.r.arms[0]), armIn(F9, K9.r.arms[1])] : null; })(), key: stat.key, t: stat.t, err: stat.err || null, phase: stat.phase, blend: +blend.toFixed(2), impacts: stat.impacts, tip: stat.tip,
        tool: K2 && K2.tool ? { name: K2.tool.name, key: tt.key, tier: tt.tier, temper: tt.temper, art: !!K2.tool.art, shown: K2.tool.g.visible } : null,
        off: K2 && K2.off ? { name: K2.off.name, art: !!K2.off.art } : (S && S.off && stat.pose ? { name: S.off, art: false, missing: true } : null),
        hide: S && S.hide && lastHide && lastHide.set ? { u: +lastHide.u.toFixed(3), w: +lastHide.w.toFixed(3), l: lastHide.l.map(function (x) { return +x.toFixed(3); }), k: +lastHide.k.toFixed(2), y: lastHide.y == null ? null : +lastHide.y.toFixed(3), r: +(lastHide.r || 0).toFixed(3) } : null,
        fish: K2 && K2.fl && K2.fl.on ? { phase: K2.fl.phase || null, float: [+K2.fl.pos.x.toFixed(3), +K2.fl.pos.y.toFixed(3), +K2.fl.pos.z.toFixed(3)], water: WATER_Y, at: [STATION.fishing.x, STATION.fishing.z] } : null,
        clothes: S && stat.pose ? { trade: trade, chest: CLOTHES[trade].fam, hat: K2 && K2.hat ? CLOTHES[trade].hat : null, tilt: K2 && K2.hat ? K2.hat.tilt || 0 : 0, apron: K2 && K2.apron ? CLOTHES[trade].apron : null } : null,
        art: Object.assign({}, ART_ST)
      };
    }
    return { look: look, cycle: cycle, update: update, place: place, sizeOf: sizeOf, detach: detach, info: info, toolTier: toolTier, artData: artData,
      TRADES: TRADES, TOOLS: TOOLS, CLOTHES: CLOTHES };
  }

  window.AFKWork = { create: create, TRADES: TRADES, MOTIONS: MOTIONS, TOOLS: TOOLS, CLOTHES: CLOTHES, GATHER_TOOL: GATHER_TOOL, FISH: { stand: FISH_STAND, float: STATION.fishing, water: WATER_Y } };
})();
