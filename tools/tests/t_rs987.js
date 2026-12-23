// RS-987: an archer struck down in the middle of a draw dropped the bow with its string still pulled back and the arrow on it: the drawn string and the arrow stayed
// as they were at that moment, and the bow fell in the box of all of it - 20 cm thick for a man - so it rested high over the floor (RS-986 took the hidden string out of
// the box; this one was drawn, so it counted). The string is let go when the bow leaves the hand (m3dDeathPrep): the rest string shows, the drawn halves and the arrow
// are switched off, and the bow falls in its own thin box. Shots: shots/rs987_*.png. RS987_N sets the falls per case (default 12)
const shotlib = require('./shotlib');
module.exports = async page=>{ page.setDefaultTimeout(0); await shotlib.install(page);
  const N = +(process.env.RS987_N || 12), SOFT = [], A = (c, m)=>{ if (c) return; if (process.env.RS987_SOFT) SOFT.push(m); else throw new Error('assert: ' + m); };   /* (RS987_SOFT=1: every failure listed at the end, for a run on an older html) */
  const r = await page.evaluate(async (N)=>{ goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{};
    for (let i=0;i<200 && !(sk3Init() && SK3.ok);i++) await new Promise(r=>setTimeout(r, 50));
    const T = THREE, sc = new T.Group(), out = { shots:{} }, ROW = new Proxy({}, { get:()=>-1 }), OPEN = new Proxy({}, { get:()=>ROW });
    let seed = 98765; const rnd = ()=>{ seed = (seed*1664525 + 1013904223) >>> 0; return seed/4294967296; }, R0 = Math.random; Math.random = rnd;
    const GEAR = { sword:g=>{ g.weapon = rsMakeWeapon(3, 1); g.offhand = rsMakeOffhand(30); g.chest = rsMakeArmour('metal', 2, 'chest'); g.legs = rsMakeArmour('metal', 2, 'legs'); },
      axe:g=>{ g.weapon = rsMakeWeapon(3, 8); g.chest = rsMakeArmour('hide', 2, 'chest'); g.legs = rsMakeArmour('hide', 2, 'legs'); },
      bow:g=>{ g.ranged = rsMakeBow(3, true); g.chest = rsMakeArmour('hide', 2, 'chest'); g.legs = rsMakeArmour('hide', 2, 'legs'); G.player.rsLastType = 'ranged'; } };
    const mk = (race, gear)=>{ G.player.race = race; G.player.rsLastType = 'melee'; for (const k of ['weapon','offhand','ranged','cape','chest','legs','head','arms','feet']) G.gear[k] = newItem(); GEAR[gear](G.gear); if (typeof rsSync==='function') rsSync();
      const m = { nm:'', x:5, y:5, hp:10, maxHp:10, alive:true }, pt = rsPlayerLook({ race }), e = m3dInstance(m, pt); e.holder.scale.setScalar(0.86*(pt.stature||1)/e.H); e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return { m, e, H:0.86*(pt.stature||1) }; };
    /* what is drawn of a thing: its meshes, none of them under a part that is switched off */
    const drawn = (obj, fn)=>{ if (obj.visible===false) return; if (obj.isMesh && obj.geometry && !obj.userData.arw && !(obj.material && obj.material.visible===false)) fn(obj); for (const ch of obj.children) drawn(ch, fn); };
    const fall = (race, gear, o)=>{ o = o || {}; G.map = OPEN; const F = mk(race, gear), e = F.e, m = F.m, rg = e.rig, t0 = rnd()*6; G.gameMode = 2; const res = { drops:[] };
      for (let k=0;k<6;k++){ FP.t = t0 + k/60; m3dPoseHumanoid(rg, t0 + k/60, 0, 0, 0, 0, e); }
      if (o.shot){ /* a whole shot: drawn, loosed, the bow let down */ for (let i=1;i<=(o.mid ? 24 : 60);i++){ const C = m3dAtkCurve(i/60); e.fol = C.fol; m3dPoseHumanoid(rg, t0, 0, C.wind, C.strike, 0, e); e.holder.updateMatrixWorld(true); if (rg.bowPiv && rg.bowPiv.userData.bowDraw) rg.bowPiv.userData.bowDraw(); if (i===24){ const bw = m3dBowParts(rg); res.drawn = !!(bw && bw.top.visible && bw.top.scale.y > 0.05); } }
        if (o.mid){ const bw = m3dBowParts(rg); res.held = !!bw && bw.top.visible && bw.bot.visible && bw.arrow.visible && !bw.str.visible && (rg.bowPiv.userData.drawK||0) > 0.5; }   /* (struck down with the arrow on the string) */
        else { e.fol = 0; for (let k=0;k<4;k++){ m3dPoseHumanoid(rg, t0, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); m3dBowString(rg); }
        const bw = m3dBowParts(rg); res.hid = !!bw && !bw.top.visible && !bw.bot.visible && !bw.arrow.visible && bw.str.visible; res.trap = !!bw && bw.top.children.some(q=>q.isMesh && q.visible) && bw.arrow.children.some(q=>q.isMesh && q.visible); } }
      e.holder.updateMatrixWorld(true);
      const a = rnd()*6.283; G.player.x = m.x + Math.cos(a); G.player.y = m.y + Math.sin(a); m.alive = false;
      m3dKill(m, { dmg:3 + rnd()*12, maxHp:10, kind:['melee','ranged','magic'][Math.floor(rnd()*3)], elem:['fire','air','earth','water'][Math.floor(rnd()*4)], crit:rnd() < 0.3 });
      const live = M3D.live, one = new Set([e]), hy = ()=>e.holder.matrixWorld.elements[13], S = e.holder.scale.y;
      M3D.live = one; try{ for (let f=0;f<300;f++){ FP.dt = 1/60; FP.t += 1/60; e.diedAt = performance.now(); e.deathTurn = G.player.turnCount||0; m3dSweep(); e.holder.updateMatrixWorld(true); } } finally { M3D.live = live; }
      res.kind = e.dkind; { const bw = rg.bowPiv && m3dBowParts(rg); res.let = !!bw && !bw.top.visible && !bw.bot.visible && !bw.arrow.visible && bw.str.visible; }
      for (const R of e.drops||[]){ const he = [R.he.x, R.he.y, R.he.z], bx = new T.Box3(); R.obj.updateMatrixWorld(true); drawn(R.obj, q=>{ if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); bx.union(new T.Box3().copy(q.geometry.boundingBox).applyMatrix4(q.matrixWorld)); });
        res.drops.push({ long:Math.max(...he)*2*S/F.H, thick:Math.min(...he)*2*S/F.H, top:(bx.max.y - hy())/F.H, low:(bx.min.y - hy())/F.H, rest:R.rest, empty:bx.isEmpty() }); }
      if (o.pic){ const fl = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 0.01, 48), new T.MeshStandardMaterial({ color:'#6a6258', roughness:1 })); fl.position.y = -0.005/e.holder.scale.y; fl.scale.setScalar(1/e.holder.scale.y); e.holder.add(fl); const d0 = e.drops && e.drops[0];
        out.shots[o.pic] = __shot(e.holder, { yaws:[0.6, 2.4], w:640, h:420, pitch:0.12, span:1.1, focus:d0 ? d0.obj.getWorldPosition(new T.Vector3()).setY(0.1) : rg.hips.getWorldPosition(new T.Vector3()).setY(0.2) }); e.holder.remove(fl); }
      sc.remove(e.holder); M3D.inst.delete(m); try{ m3dRelease(e); }catch(err){} return res; };
    const stat = (race, gear, n, o)=>{ const L = []; for (let i=0;i<n;i++) L.push(fall(race, gear, Object.assign({}, o, { pic:o && o.pic && i < 2 ? o.pic + (i ? '_' + i : '') : null }))); const D0 = L.map(q=>q.drops[0]).filter(Boolean), D = D0.filter(d=>d.rest >= 0.4), mx = k=>+Math.max(...D.map(d=>d[k])).toFixed(4), mn = k=>+Math.min(...D.map(d=>d[k])).toFixed(4);
      return { kind:L[0].kind, n, drops:L.map(q=>q.drops.length), drawn:L.filter(q=>q.drawn).length, held:L.filter(q=>q.held).length, let:L.filter(q=>q.let).length, hid:L.filter(q=>q.hid).length, trap:L.filter(q=>q.trap).length, long:mx('long'), thick:mx('thick'), top:mx('top'), low:mx('low'), lowMin:mn('low'), thickAll:+Math.max(...D0.map(d=>d.thick)).toFixed(4), resting:D.length, empty:D0.filter(d=>d.empty).length };   /* (where it lies: of the falls that came to rest) */ };
    out.bowPlain = stat('Wood Elf', 'bow', N, {}); out.bowMid = stat('Wood Elf', 'bow', N, { shot:1, mid:1, pic:'bow' }); out.bowMidDwarf = stat('Dwarf', 'bow', N, { shot:1, mid:1 }); out.bowMidDragon = stat('Dragonborn', 'bow', N, { shot:1, mid:1 }); out.bowShot = stat('Human', 'bow', N, { shot:1 });
    Math.random = R0; return out; }, N);
  for (const k in r.shots) shotlib.save(r.shots[k], 'rs987_' + k); delete r.shots;
  for (const k in r) console.log(k, JSON.stringify(r[k]));
  for (const k of ['bowPlain', 'bowMid', 'bowMidDwarf', 'bowMidDragon', 'bowShot']) A(r[k].kind==='man' && r[k].drops.every(n=>n >= 1) && r[k].empty===0, k + ': every fall drops the bow: ' + JSON.stringify(r[k]));
  for (const k of ['bowMid', 'bowMidDwarf', 'bowMidDragon']){ const d = r[k];
    A(d.drawn===N && d.held===N, k + ': the archer falls with the bow drawn and the arrow on the string: ' + JSON.stringify(d));
    A(d.let===N, k + ': the dropped bow\'s string is let go - the rest string shows, the drawn halves and the arrow do not: ' + d.let + ' of ' + N);
    A(d.thickAll <= r.bowPlain.thickAll + 0.003, k + ': it falls in a box as thin as a bow never drawn: ' + d.thickAll + ' of its height (never drawn ' + r.bowPlain.thickAll + ')');
    A(d.resting >= N - 1, k + ': it comes to rest: ' + d.resting + ' of ' + N);
    A(d.low < 0.012 && d.lowMin > -0.03, k + ': and lies on the floor - its lowest drawn point within 0.012 of its height of it (2 cm for a man): ' + d.lowMin + ' to ' + d.low);
    A(d.top < 0.12, k + ': flat: ' + d.top); }
  A(r.bowShot.hid===N && r.bowShot.let===N && r.bowShot.low < 0.012 && r.bowShot.thickAll <= r.bowPlain.thickAll + 0.003, 'a bow dropped after a whole shot lies as before (RS-986): ' + JSON.stringify(r.bowShot));
  A(r.bowPlain.low < 0.012 && r.bowPlain.let===N, 'and one never drawn: ' + JSON.stringify(r.bowPlain));
  if (SOFT.length) throw new Error(SOFT.length + ' failed:\n' + SOFT.join('\n'));
};
