// RS-986: two flaws of the two-legged figures (the hero looks, which the townsfolk, the raiders and Depthcrawl AFK's heroes wear; the kit monsters too).
// 1. A bow dropped after a shot lay on an invisible box. The drawn string's two halves and the nocked arrow are meshes in groups that are switched off once the arrow
//    has left; the dropped thing's box (m3dRbObb, m3dRbBox) went into those groups, so the box was 10-12 cm thick and the bow rested up to 9 cm over the floor. A part
//    hidden by a group above it is no longer counted (m3dRbSeen); what was asked for is still measured when it is itself switched off.
// 2. The two-handed chop (great axe, halberd: chop2) and the greatsword's cleave (cleave2) ended with the weapon arm straight down at the hip and turned in, and the
//    follow-through carried it on back: both fists and the shaft went through the pelvis and out behind it. Both blows now end before the body. Measured with the
//    zchop2 probe's own measure (t_zchop2.run): how far behind the body's front the fists and the shaft's points lie through the blow, in the figure's heights.
// Shots: shots/rs986_*.png. RS986_N sets the falls per case (default 12)
const shotlib = require('./shotlib'), chop = require('./t_zchop2');
module.exports = async page=>{ page.setDefaultTimeout(0); await shotlib.install(page);
  const N = +(process.env.RS986_N || 12), SOFT = [], A = (c, m)=>{ if (c) return; if (process.env.RS986_SOFT) SOFT.push(m); else throw new Error('assert: ' + m); };   /* (RS986_SOFT=1: every failure listed at the end, for a run on an older html) */
  // 2. the blows (first: it starts the game)
  const CASES = ['Human greataxe', 'Dwarf greataxe', 'Halfling greataxe', 'Gnome greataxe', 'Wood Elf greataxe', 'Half-Orc greataxe', 'Dragonborn greataxe', 'Tiefling greataxe', 'Human heavy greataxe', 'Dwarf heavy greataxe',
    'Human halberd', 'Dwarf halberd', 'Dragonborn halberd', 'Human greatsword', 'Dwarf greatsword', 'Dragonborn greatsword', 'Human spear', 'Dwarf spear', 'Human staff', 'Dwarf staff', 'orc', 'goblin warlord', 'warlord', 'lizardfolk chieftain', 'frost giant'];
  const c = await chop.run(page, { shot:true, only:CASES });
  for (const k of ['Dwarf greataxe', 'Human greatsword', 'orc']) if (c[k] && c[k].shots) c[k].shots.forEach((u, i)=>shotlib.save(u, 'rs986_' + k.replace(/\W+/g, '_') + '_' + String(c[k].A[i]).replace('.', '')));
  const WANT = { greataxe:'chop2', halberd:'chop2', greatsword:'cleave2', spear:'thrust2', staff:'sweep2' };
  for (const k of CASES){ const q = c[k]; A(q && !q.err && !q.skip, k + ': measured ' + JSON.stringify(q && (q.err || q.skip)));
    console.log(k.padEnd(22), q.swing, 'blow: fists', q.fist, 'shaft', q.shaft, 'guard', q.guard, 'off-hand gap', q.gapBlow, 'head at the hit', q.tipHit, 'fist at the hit', q.fistHit, 'moved', q.moved);
    const w = k.split(' ').pop(); if (WANT[w]) A(q.swing===WANT[w], k + ' swings ' + WANT[w] + ': ' + q.swing); else A(q.swing==='chop2', k + ' chops: ' + q.swing);
    A(q.skin > 1000, k + ': the body has a skin to measure against');
    A(q.guard < 0.005, k + ': at guard the fists and the shaft are before the body: ' + q.guard);
    A(q.fist < 0.005, k + ': through the blow and its follow-through no fist goes behind the body\'s front: ' + q.fist + ' of its height at ' + q.at);
    A(q.shaft < 0.005, k + ': nor any point of the shaft: ' + q.shaft + ' at ' + q.at);
    A(q.moved > 0.3, k + ': the blow moves the weapon: ' + q.moved);
    if (q.swing==='chop2' || q.swing==='cleave2'){
      A(q.fistHit[0] > 0.12, k + ': at the hit the weapon fist is well before the hips (it was in them): ' + q.fistHit[0]);
      A(q.fistHit[1] < q.fistHit[2], k + ': and below the shoulder - the blow has come down: ' + q.fistHit);
      A(q.tipHit[0] > 0.5 && q.tipHit[1] < 0.62 && q.tipHit[1] > 0.1, k + ': the head of the weapon is out before the figure, between the knee and the chest, when the blow lands: ' + q.tipHit);
      A(q.tipLow > 0.05, k + ': and never in the ground: ' + q.tipLow); }
    if (!/orc|warlord|lizard|giant/.test(k)) A(q.gapBlow < 0.03, k + ': the off hand stays on the grip through the blow: ' + q.gapBlow); }
  // 1. the dropped bow, and the box
  const r = await page.evaluate(async (N)=>{ saveCurrentGame = ()=>{};
    const T = THREE, sc = new T.Group(), out = { shots:{} }, ROW = new Proxy({}, { get:()=>-1 }), OPEN = new Proxy({}, { get:()=>ROW });
    let seed = 98765; const rnd = ()=>{ seed = (seed*1664525 + 1013904223) >>> 0; return seed/4294967296; }, R0 = Math.random; Math.random = rnd;
    /* the box itself */
    { const hold = new T.Group(), geo = new T.BoxGeometry(0.2, 0.2, 0.2), mat = new T.MeshBasicMaterial(), g = new T.Group(), a = new T.Mesh(geo, mat), hid = new T.Group(), b = new T.Mesh(geo, mat); b.position.x = 5; hid.add(b); hid.visible = false; g.add(a, hid); hold.add(g); hold.updateMatrixWorld(true);
      const sx = bx=>bx.isEmpty() ? -1 : +bx.getSize(new T.Vector3()).x.toFixed(3); out.box = { seen:sx(m3dRbBox([g], hold)), obb:sx(m3dRbObb(g, hold).box) };
      g.visible = false; out.box.rootOff = sx(m3dRbBox([g], hold)); out.box.rootOffObb = m3dRbObb(g, hold) ? sx(m3dRbObb(g, hold).box) : -1; g.visible = true; a.visible = false; out.box.meshOff = sx(m3dRbBox([g], hold)); out.box.meshOffObb = m3dRbObb(g, hold) ? 1 : -1; }
    const GEAR = { sword:g=>{ g.weapon = rsMakeWeapon(3, 1); g.offhand = rsMakeOffhand(30); g.chest = rsMakeArmour('metal', 2, 'chest'); g.legs = rsMakeArmour('metal', 2, 'legs'); },
      axe:g=>{ g.weapon = rsMakeWeapon(3, 8); g.chest = rsMakeArmour('hide', 2, 'chest'); g.legs = rsMakeArmour('hide', 2, 'legs'); },
      bow:g=>{ g.ranged = rsMakeBow(3, true); g.chest = rsMakeArmour('hide', 2, 'chest'); g.legs = rsMakeArmour('hide', 2, 'legs'); G.player.rsLastType = 'ranged'; } };
    const mk = (race, gear)=>{ G.player.race = race; G.player.rsLastType = 'melee'; for (const k of ['weapon','offhand','ranged','cape','chest','legs','head','arms','feet']) G.gear[k] = newItem(); GEAR[gear](G.gear); if (typeof rsSync==='function') rsSync();
      const m = { nm:'', x:5, y:5, hp:10, maxHp:10, alive:true }, pt = rsPlayerLook({ race }), e = m3dInstance(m, pt); e.holder.scale.setScalar(0.86*(pt.stature||1)/e.H); e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return { m, e, H:0.86*(pt.stature||1) }; };
    /* what is drawn of a thing: its meshes, none of them under a part that is switched off */
    const drawn = (obj, fn)=>{ if (obj.visible===false) return; if (obj.isMesh && obj.geometry && !obj.userData.arw && !(obj.material && obj.material.visible===false)) fn(obj); for (const ch of obj.children) drawn(ch, fn); };
    const fall = (race, gear, o)=>{ o = o || {}; G.map = OPEN; const F = mk(race, gear), e = F.e, m = F.m, rg = e.rig, t0 = rnd()*6; G.gameMode = 2; const res = { drops:[] };
      for (let k=0;k<6;k++){ FP.t = t0 + k/60; m3dPoseHumanoid(rg, t0 + k/60, 0, 0, 0, 0, e); }
      if (o.shot){ /* a whole shot: drawn, loosed, the bow let down */ for (let i=1;i<=60;i++){ const C = m3dAtkCurve(i/60); e.fol = C.fol; m3dPoseHumanoid(rg, t0, 0, C.wind, C.strike, 0, e); e.holder.updateMatrixWorld(true); if (rg.bowPiv && rg.bowPiv.userData.bowDraw) rg.bowPiv.userData.bowDraw(); if (i===24){ const bw = m3dBowParts(rg); res.drawn = !!(bw && bw.top.visible && bw.top.scale.y > 0.05); } }
        e.fol = 0; for (let k=0;k<4;k++){ m3dPoseHumanoid(rg, t0, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); m3dBowString(rg); }
        const bw = m3dBowParts(rg); res.hid = !!bw && !bw.top.visible && !bw.bot.visible && !bw.arrow.visible && bw.str.visible; res.trap = !!bw && bw.top.children.some(q=>q.isMesh && q.visible) && bw.arrow.children.some(q=>q.isMesh && q.visible); }   /* (the halves' own meshes still say visible: what the old box counted) */
      e.holder.updateMatrixWorld(true);
      const a = rnd()*6.283; G.player.x = m.x + Math.cos(a); G.player.y = m.y + Math.sin(a); m.alive = false;
      m3dKill(m, { dmg:3 + rnd()*12, maxHp:10, kind:['melee','ranged','magic'][Math.floor(rnd()*3)], elem:['fire','air','earth','water'][Math.floor(rnd()*4)], crit:rnd() < 0.3 });
      const live = M3D.live, one = new Set([e]), hy = ()=>e.holder.matrixWorld.elements[13], S = e.holder.scale.y;
      M3D.live = one; try{ for (let f=0;f<300;f++){ FP.dt = 1/60; FP.t += 1/60; e.diedAt = performance.now(); e.deathTurn = G.player.turnCount||0; m3dSweep(); e.holder.updateMatrixWorld(true); } } finally { M3D.live = live; }
      res.kind = e.dkind;
      for (const R of e.drops||[]){ const he = [R.he.x, R.he.y, R.he.z], bx = new T.Box3(); R.obj.updateMatrixWorld(true); drawn(R.obj, q=>{ if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); bx.union(new T.Box3().copy(q.geometry.boundingBox).applyMatrix4(q.matrixWorld)); });
        res.drops.push({ long:Math.max(...he)*2*S/F.H, thick:Math.min(...he)*2*S/F.H, top:(bx.max.y - hy())/F.H, low:(bx.min.y - hy())/F.H, rest:R.rest, empty:bx.isEmpty() }); }
      if (o.pic){ const fl = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 0.01, 48), new T.MeshStandardMaterial({ color:'#6a6258', roughness:1 })); fl.position.y = -0.005/e.holder.scale.y; fl.scale.setScalar(1/e.holder.scale.y); e.holder.add(fl); const d0 = e.drops && e.drops[0];
        out.shots[o.pic] = __shot(e.holder, { yaws:[0.6, 2.4], w:640, h:420, pitch:0.12, span:1.1, focus:d0 ? d0.obj.getWorldPosition(new T.Vector3()).setY(0.1) : rg.hips.getWorldPosition(new T.Vector3()).setY(0.2) }); e.holder.remove(fl); }
      sc.remove(e.holder); M3D.inst.delete(m); try{ m3dRelease(e); }catch(err){} return res; };
    const stat = (race, gear, n, o)=>{ const L = []; for (let i=0;i<n;i++) L.push(fall(race, gear, Object.assign({}, o, { pic:o && o.pic && i < 2 ? o.pic + (i ? '_' + i : '') : null }))); const D0 = L.map(q=>q.drops[0]).filter(Boolean), D = D0.filter(d=>d.rest >= 0.4), mx = k=>+Math.max(...D.map(d=>d[k])).toFixed(4), mn = k=>+Math.min(...D.map(d=>d[k])).toFixed(4);
      return { kind:L[0].kind, n, drops:L.map(q=>q.drops.length), drawn:L.filter(q=>q.drawn).length, hid:L.filter(q=>q.hid).length, trap:L.filter(q=>q.trap).length, long:mx('long'), thick:mx('thick'), top:mx('top'), low:mx('low'), lowMin:mn('low'), thickAll:+Math.max(...D0.map(d=>d.thick)).toFixed(4), resting:D.length, empty:D0.filter(d=>d.empty).length };   /* (where it lies: of the falls that came to rest) */ };
    out.bowPlain = stat('Wood Elf', 'bow', N, {}); out.bowShot = stat('Wood Elf', 'bow', N, { shot:1, pic:'bow' }); out.bowShotDwarf = stat('Dwarf', 'bow', N, { shot:1 }); out.bowShotDragon = stat('Dragonborn', 'bow', N, { shot:1 });
    out.sword = stat('Human', 'sword', N, {}); out.axe = stat('Half-Orc', 'axe', N, { pic:'halberd' });
    Math.random = R0; return out; }, N);
  for (const k in r.shots) shotlib.save(r.shots[k], 'rs986_' + k); delete r.shots;
  for (const k in r) console.log(k, JSON.stringify(r[k]));
  A(r.box.seen===0.2 && r.box.obb===0.2, 'a part under a group that is switched off is not in a thing\'s box: ' + JSON.stringify(r.box));
  A(r.box.rootOff===0.2 && r.box.rootOffObb===0.2, 'a thing that is itself switched off is still measured, not an empty box: ' + JSON.stringify(r.box));
  A(r.box.meshOff===-1 && r.box.meshOffObb===-1, 'a mesh switched off by its own flag is left out as before: ' + JSON.stringify(r.box));
  for (const k of ['bowPlain', 'bowShot', 'bowShotDwarf', 'bowShotDragon', 'sword', 'axe']) A(r[k].kind==='man' && r[k].drops.every(n=>n >= 1) && r[k].empty===0, k + ': every fall drops what was held: ' + JSON.stringify(r[k]));
  A(r.sword.drops.some(n=>n===2), 'a sword and a shield both fall (a shield slung on the back stays there): ' + r.sword.drops);
  for (const k of ['bowShot', 'bowShotDwarf', 'bowShotDragon']){ const d = r[k];
    A(d.drawn===N && d.hid===N && d.trap===N, k + ': the bow was drawn and loosed, its drawn string and arrow switched off by their groups: ' + JSON.stringify(d));
    A(d.thickAll <= r.bowPlain.thickAll + 0.003, k + ': a bow dropped after a shot falls in a box as thin as one never drawn: ' + d.thickAll + ' of its height (never drawn ' + r.bowPlain.thickAll + ')');
    A(d.resting >= N - 1, k + ': it comes to rest: ' + d.resting + ' of ' + N);
    A(d.low < 0.012 && d.lowMin > -0.03, k + ': and lies on the floor - its lowest drawn point within 0.012 of its height of it (2 cm for a man), not up on a box nobody sees: ' + d.lowMin + ' to ' + d.low);
    A(d.top < 0.12, k + ': flat: ' + d.top); }
  A(r.bowPlain.low < 0.012 && r.axe.low < 0.02 && r.sword.low < 0.02, 'a bow never drawn, a halberd and a sword lie on the floor too: ' + r.bowPlain.low + ', ' + r.axe.low + ', ' + r.sword.low);
  if (SOFT.length) throw new Error(SOFT.length + ' failed:\n' + SOFT.join('\n'));
};
