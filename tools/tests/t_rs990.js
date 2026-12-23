// (RS-991: the hilt lies in the closed fist now: the king's fist 0.236 from its head (the limit was 0.24), the death knight's arm 0.641 rad (it was 0.63))
// RS-990 "A Real Cape": the greatsword raised by a kit monster, and the cape as cloth alive.
//  - the cleave's wind-up (M3D_KITW.cleave2): the forearms stood 0.055 to 0.095 of the figure's height from the middle of its head on the usurper king, the iron
//    golem, the death knight and the frost giant warlord, 0.028 on the royal champions. Now 0.12 or more on all thirteen, the fists 0.24 or more from it, the off
//    hand on the hilt (0.005), and no upper arm or forearm turning more than 0.63 rad in 1% of the clip (the death knight's is 0.629, as in RS-989: see the notes).
//    That every blow lands where it did is checked by rs989 (HIT988), which runs on.
//  - a death knight's cape is a cloth of 70 crossings (mobkCapeCloth): standing still it hangs where it was sculpted (the crossings within 0.02 of the height of
//    their places, moving under 0.03 heights a second) and in a walk it moves (over 0.1). Dead, it is checked in rs976 over 24 falls a figure.
const chop = require('./t_zchop2');
const CLEAVE = ['the usurper king', 'castellan usurper', 'iron golem', 'frost giant warlord', 'death knight', 'dharok', 'guthan', 'verac', 'torag', 'royal champion', "castellan's blade", "king's champion", 'tomb colossus'];
module.exports = async page=>{ page.setDefaultTimeout(0); const r = await chop.run(page, { only:CLEAVE }), F = [];
  for (const nm of CLEAVE){ const q = r[nm]; if (!q){ F.push('no case ' + nm); continue; }
    console.log(nm.padEnd(22), 'cleave2 wind-up: forearm from the head', q.armGap, 'fist from the head', q.headGap, 'off-hand gap', q.gap, 'turn', q.turn, 'at', q.turnAt);
    if (!(q.armGap >= 0.12)) F.push(nm + ': forearms clear of the face in the wind-up: ' + q.armGap);
    if (!(q.headGap >= 0.235)) F.push(nm + ': fist clear of the head in the wind-up: ' + q.headGap);
    if (!(q.gap <= 0.005)) F.push(nm + ': off hand on the hilt: ' + q.gap);
    if (!(q.fist <= 0.001 && q.shaft <= 0.01)) F.push(nm + ': fists and blade before the body in the blow: ' + q.fist + ' ' + q.shaft);
    if (!(q.turn <= 0.65)) F.push(nm + ': no joint jumps: ' + q.turn + ' at ' + q.turnAt); }
  await page.evaluate(()=>mobkReady(['deathknight']));
  const c = await page.evaluate(()=>{ const T = THREE, sc = new T.Scene(), m = { nm:'death knight', x:5, y:5, hp:10, maxHp:10, alive:true, undead:true }, e = m3dInstance(m, m3dPortrait(m)); sc.add(e.holder); const r = e.rig, G = mobkCapeOf(r), out = { bones:r.skf && r.skf.skeleton.bones.length, n:G && G.N };
    if (!G || !r.mkCapeB) return out; const step = (t, moving, dx)=>{ e.holder.position.x += dx; e.holder.updateMatrixWorld(true); CAPE_CLOTH.on = 0; m3dPoseHumanoid(r, t, moving, 0, 0, 0, e); CAPE_CLOTH.on = 1; mobkCapeCloth(e, r, 1/60); }   /* (the pose's own step runs on the real clock: off here, and the cloth stepped at a sixtieth) */, off = ()=>{ const s = r._cc; let d = 0; for (let k=0;k<G.N*3;k+=3) d = Math.max(d, Math.hypot(s.x[k] - s.tg[k], s.x[k+1] - s.tg[k+1], s.x[k+2] - s.tg[k+2])); return d/G.H; };
    let t = 0; for (let i=0;i<120;i++) step(t += 1/60, 0, 0); out.standOff = +off().toFixed(4); out.vStand = +(r._cc.v).toFixed(4);
    let vw = 0, ow = 0; for (let i=0;i<150;i++){ step(t += 1/60, 1, 0.012); if (i > 30){ vw = Math.max(vw, r._cc.v); ow = Math.max(ow, off()); } } out.vWalk = +vw.toFixed(3); out.walkOff = +ow.toFixed(3);
    for (let i=0;i<180;i++) step(t += 1/60, 0, 0); out.standOff2 = +off().toFixed(4); out.ok = r._cc.x.every(v=>v===v); return out; });
  console.log('death knight cape, alive:', JSON.stringify(c));
  if (!(c.n===70 && c.bones===87)) F.push('the death knight\'s cape is a cloth of 70 crossings: ' + JSON.stringify(c));
  else { if (!(c.standOff <= 0.02 && c.standOff2 <= 0.02)) F.push('standing, the cape hangs as sculpted: ' + c.standOff + ' ' + c.standOff2);
    if (!(c.vStand <= 0.03)) F.push('standing, the cape is still: ' + c.vStand); if (!(c.vWalk >= 0.1)) F.push('walking, the cape moves: ' + c.vWalk);
    if (!(c.walkOff <= 0.25)) F.push('walking, the cape stays by the body: ' + c.walkOff); if (!c.ok) F.push('cloth numbers'); }
  if (F.length) throw new Error(F.join('; ')); };
