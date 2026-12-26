// node hands.js in.json out.json : a body's finger bones and three poses of its hands, worked out ahead with the game's own afk/src/hands3d.js (the page then only turns the bones).
// in: { pos, index, si, sw (0..255), joints, hosts, h, rod (the staff's radius, m) } ; out: { si, sw, bones [{ parent, at }], hands { ease, claw, grip: [quaternion], at, a }, how }
'use strict';
const fs = require('fs'); global.window = global; require('../../afk/src/hands3d.js'); const H = global.AFKHands, D = JSON.parse(fs.readFileSync(process.argv[2]));
const o = { pos: Float32Array.from(D.pos), index: Uint32Array.from(D.index), si: Uint8Array.from(D.si), sw: Uint8Array.from(D.sw), joints: D.joints, hosts: D.hosts, h: D.h }, B = H.build(null, o), out = { how: B.sides.map((M) => M.ok ? (M.mitt ? 'mitt' : 'five') : M.why) };
if (B.sides.every((M) => M.ok)) {
  const R = B.sides[0], c = []; for (let i = 0; i < 12; i++) c.push([D.rod * Math.cos(i * Math.PI / 6), D.rod * Math.sin(i * Math.PI / 6)]);
  const g = H.grip(R, () => c, { fist: 2.4 }), both = (k) => B.sides.map((M) => H.relax(M, k).q).flat(); const r = (q) => q.map((v) => +v.toFixed(4));
  out.bones = B.bones.map((b) => ({ parent: b.parent, at: r(b.at) })); out.hands = { ease: both(0.8).map(r), claw: both(1.25).map(r), grip: g.q.map(r), at: r(g.c), a: r(R.frame.a) }; out.gap = g.gap; out.pen = g.pen; out.si = Array.from(o.si); out.sw = Array.from(o.sw);
}
fs.writeFileSync(process.argv[3], JSON.stringify(out)); console.log(process.argv[2], JSON.stringify(out.how), out.gap ? 'gap ' + out.gap.map((x) => x.toFixed(3)) + ' pen ' + out.pen.toFixed(4) : '');
